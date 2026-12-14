"use server";

import { db } from "@/db";
import { salesOrders, salesOrderItems, invoices } from "@/db/schema/sales";
import { customers, products, users } from "@/db/schema/master";
import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth-guard";
import { recordStockOut } from "@/services/stock";
import { createJournalEntry } from "@/services/journal";
import { generateDocNumber } from "@/services/numbering";
import { logAudit } from "@/services/audit";
import { terimaFromPelanggan } from "@/services/payment";

export async function getDetailSO(id: number) {
  try {
    // Fungsi "use server" adalah endpoint POST publik: tanpa penjaga ini
    // siapa pun, bahkan tanpa login, dapat memanggilnya (NF-2/NF-3, §4.2 — SO: L untuk keempat peran).
    await requireRole(["owner", "gudang", "sales", "keuangan"]);

    const [so] = await db
      .select({
        id: salesOrders.id,
        nomor: salesOrders.nomor,
        tanggal: salesOrders.tanggal,
        status: salesOrders.status,
        total: salesOrders.total,
        metodePembayaran: salesOrders.metodePembayaran,
        uangDiterima: salesOrders.uangDiterima,
        uangKembalian: salesOrders.uangKembalian,
        bayarAwal: salesOrders.bayarAwal,
        jumlahCicilan: salesOrders.jumlahCicilan,
        tenggat: salesOrders.tenggat,
        namaCustomer: customers.nama,
        dibuatOleh: users.nama,
      })
      .from(salesOrders)
      .leftJoin(customers, eq(salesOrders.customerId, customers.id))
      .leftJoin(users, eq(salesOrders.dibuatOleh, users.id))
      .where(eq(salesOrders.id, id));

    if (!so) {
      return { success: false, error: "Dokumen Sales Order tidak ditemukan di database." };
    }

    const items = await db
      .select({
        id: salesOrderItems.id,
        productId: salesOrderItems.productId,
        namaProduk: products.nama,
        qty: salesOrderItems.qty,
        hargaSatuan: salesOrderItems.hargaSatuan,
        subtotal: salesOrderItems.subtotal,
      })
      .from(salesOrderItems)
      .leftJoin(products, eq(salesOrderItems.productId, products.id))
      .where(eq(salesOrderItems.soId, id));

    const [invoice] = await db
      .select({
        id: invoices.id,
        nomor: invoices.nomor,
        tanggal: invoices.tanggal,
        jatuhTempo: invoices.jatuhTempo,
        total: invoices.total,
        status: invoices.status,
        statusBayar: invoices.statusBayar,
      })
      .from(invoices)
      .where(eq(invoices.soId, id))
      .orderBy(desc(invoices.id))
      .limit(1);

    return {
      success: true,
      data: { ...so, items, invoice: invoice ?? null },
    };
  } catch (error) {
    console.error("Gagal mengambil detail SO:", error);
    return { success: false, error: "Terjadi kesalahan server saat mengambil detail data." };
  }
}

export async function confirmSO(id: number) {
  try {
    const sesi = await requireRole(["owner", "sales"]);

    await db.transaction(async (tx) => {
      const [so] = await tx
        .select({ id: salesOrders.id, status: salesOrders.status })
        .from(salesOrders)
        .where(eq(salesOrders.id, id))
        .for("update");

      if (!so) throw new Error("Sales Order tidak ditemukan.");
      if (so.status !== "draft") {
        throw new Error(
          `Hanya SO berstatus DRAFT yang dapat dikonfirmasi. Status sekarang: ${so.status}.`,
        );
      }

      await tx
        .update(salesOrders)
        .set({ status: "confirmed" })
        .where(eq(salesOrders.id, id));

      await logAudit(tx, {
        userId: sesi.userId,
        aksi: "update",
        entitas: "sales_orders",
        entitasId: id,
        detail: { status: "confirmed" },
      });
    });

    revalidatePath(`/penjualan/so/${id}`);
    revalidatePath(`/penjualan/so`);

    return { success: true };
  } catch (error) {
    console.error("Gagal update status SO:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal mengkonfirmasi Sales Order.",
    };
  }
}

export async function generateInvoiceAndCutStock(soId: number) {
  try {
    const sesi = await requireRole(["owner", "sales"]);

    await db.transaction(async (tx) => {
      const [so] = await tx
        .select()
        .from(salesOrders)
        .where(eq(salesOrders.id, soId))
        .for("update");
      if (!so) throw new Error("Sales Order tidak ditemukan.");
      if (so.status !== "confirmed") {
        throw new Error(
          `Hanya SO berstatus CONFIRMED yang dapat di-invoice. Status sekarang: ${so.status}.`,
        );
      }

      const [invoiceLama] = await tx
        .select({ nomor: invoices.nomor })
        .from(invoices)
        .where(eq(invoices.soId, soId))
        .limit(1);
      if (invoiceLama) {
        throw new Error(
          `Pesanan ini sudah memiliki invoice ${invoiceLama.nomor}.`,
        );
      }

      const items = await tx
        .select()
        .from(salesOrderItems)
        .where(eq(salesOrderItems.soId, soId));
      if (items.length === 0)
        throw new Error("Tidak ada item barang dalam pesanan ini.");

      const tanggal = new Date();
      const jatuhTempo = new Date(tanggal);
      jatuhTempo.setDate(jatuhTempo.getDate() + 30);

      const nomorInvoice = await generateDocNumber(tx, "INV");

      const [invoice] = await tx
        .insert(invoices)
        .values({
          nomor: nomorInvoice,
          soId: so.id,
          tanggal: tanggal.toISOString().split("T")[0],
          jatuhTempo: jatuhTempo.toISOString().split("T")[0],
          total: so.total,
          totalHpp: "0",
          status: "posted",
        })
        .returning({ id: invoices.id });

      const invoiceId = invoice!.id;

      let totalHpp = 0;
      for (const item of items) {
        const [prod] = await tx
          .select({ nama: products.nama })
          .from(products)
          .where(eq(products.id, item.productId));
        if (!prod)
          throw new Error(`Data produk dengan ID ${item.productId} tidak ditemukan.`);

        try {
          const { hppTotal } = await recordStockOut(tx, {
            productId: item.productId,
            qty: Number(item.qty),
            refType: "invoice",
            refId: invoiceId,
            keterangan: `Invoice ${nomorInvoice}`,
          });
          totalHpp += Number(hppTotal || 0);
        } catch (galat) {
          const pesan = galat instanceof Error ? galat.message : String(galat);
          throw new Error(`Produk "${prod.nama}": ${pesan}`);
        }
      }

      const totalJual = Number(so.total || 0);
      if (totalJual <= 0) {
        throw new Error("Total nilai Sales Order harus lebih besar dari 0 untuk memproses invoice.");
      }

      const j3 = await createJournalEntry(tx, {
        tanggal,
        keterangan: `Penjualan ${nomorInvoice}`,
        refType: "invoice",
        refId: invoiceId,
        userId: sesi.userId,
        lines: [
          { accountCode: "1-200", debit: totalJual, kredit: 0 },
          { accountCode: "4-100", debit: 0, kredit: totalJual },
        ],
      });

      let j4: { journalEntryId: number; nomor: string } | null = null;
      if (totalHpp > 0) {
        j4 = await createJournalEntry(tx, {
          tanggal,
          keterangan: `Harga pokok penjualan ${nomorInvoice}`,
          refType: "invoice_hpp",
          refId: invoiceId,
          userId: sesi.userId,
          lines: [
            { accountCode: "5-100", debit: totalHpp, kredit: 0 },
            { accountCode: "1-300", debit: 0, kredit: totalHpp },
          ],
        });
      }

      await tx
        .update(invoices)
        .set({
          totalHpp: totalHpp.toFixed(2),
          journalEntryId: j3.journalEntryId,
          journalEntryHppId: j4 ? j4.journalEntryId : null,
        })
        .where(eq(invoices.id, invoiceId));

      // DP (bayar awal) pada SO utang = penerimaan pertama atas invoice ini:
      // J5 D Kas / K Piutang, sehingga sisa piutang = total − DP.
      // ponytail: DP dibukukan pada tanggal invoice, bukan tanggal SO, karena bagan
      // akun belum punya "Uang Muka Penjualan"; tambahkan akun itu bila DP perlu
      // tercatat sebelum barang dikirim.
      const bayarAwal = so.metodePembayaran === "utang" ? Number(so.bayarAwal || 0) : 0;
      if (bayarAwal > 0) {
        await terimaFromPelanggan(tx, {
          invoiceId,
          tanggal,
          jumlah: bayarAwal,
          metode: "kas",
          userId: sesi.userId,
        });
      }

      await tx
        .update(salesOrders)
        .set({ status: "invoiced" })
        .where(eq(salesOrders.id, so.id));

      await logAudit(tx, {
        userId: sesi.userId,
        aksi: "post",
        entitas: "invoices",
        entitasId: invoiceId,
        detail: {
          nomor: nomorInvoice,
          soId: so.id,
          total: totalJual,
          totalHpp,
          jurnalPendapatan: j3.nomor,
          jurnalHpp: j4 ? j4.nomor : null,
        },
      });
    });

    revalidatePath(`/penjualan/so/${soId}`);
    revalidatePath(`/penjualan/so`);
    revalidatePath(`/penjualan/so/invoice`);
    return { success: true };
  } catch (error) {
    console.error("Gagal Generate Invoice:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memproses Invoice dan memotong stok.",
    };
  }
}

export async function markCashInvoicePaidOnPrint(soId: number) {
  try {
    const sesi = await requireRole(["owner", "sales", "keuangan"]);

    let statusBayarHasil: "belum" | "lunas" = "belum";

    await db.transaction(async (tx) => {
      const [so] = await tx
        .select({
          id: salesOrders.id,
          metodePembayaran: salesOrders.metodePembayaran,
        })
        .from(salesOrders)
        .where(eq(salesOrders.id, soId));

      if (!so) throw new Error("Sales Order tidak ditemukan.");

      const [inv] = await tx
        .select({
          id: invoices.id,
          nomor: invoices.nomor,
          statusBayar: invoices.statusBayar,
          total: invoices.total,
        })
        .from(invoices)
        .where(eq(invoices.soId, soId))
        .orderBy(desc(invoices.id))
        .limit(1)
        .for("update"); // cetak ganda bersamaan: yang kedua menunggu lalu melihat "lunas"

      if (!inv) {
        statusBayarHasil = "belum";
        return;
      }

      if (so.metodePembayaran === "cash" && inv.statusBayar !== "lunas") {
        // Jalur pelunasan yang sama dengan halaman Pembayaran: jurnal J5
        // (D Kas / K Piutang), baris payments, status lunas, dan audit.
        await terimaFromPelanggan(tx, {
          invoiceId: inv.id,
          tanggal: new Date(),
          jumlah: Number(inv.total),
          metode: "kas",
          userId: sesi.userId,
        });

        statusBayarHasil = "lunas";
      } else {
        statusBayarHasil = inv.statusBayar === "lunas" ? "lunas" : "belum";
      }
    });

    revalidatePath(`/penjualan/so/${soId}`);
    revalidatePath(`/penjualan/so/invoice`);

    return { success: true, statusBayar: statusBayarHasil };
  } catch (error) {
    console.error("Gagal memperbarui status bayar invoice cash:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memperbarui status pembayaran invoice.",
    };
  }
}