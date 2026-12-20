"use server";

import { db } from "@/db";
import { salesOrders, salesOrderItems } from "@/db/schema/sales";
import { customers, products } from "@/db/schema/master";
import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth-guard";
import { generateDocNumber } from "@/services/numbering";
import { logAudit } from "@/services/audit";
import { skemaSO } from "@/lib/validations/penjualan";
import { formatDesimal, subtotalItem, totalItem } from "@/lib/validations/pembelian";

export interface CreateSOItemInput {
  productId: string | number;
  qty: number;
  harga: number;
  subtotal: number;
}

export interface CreateSOPayload {
  customerId: string | number;
  tanggal: string;
  total: number;
  metodePembayaran?: "cash" | "utang";
  uangDiterima?: number;
  uangKembalian?: number;
  jumlahCicilan?: number;
  tenggat?: string | null;
  bayarAwal?: number;
  sisaPiutang?: number;
  statusPelunasan?: "Lunas" | "Belum Lunas";
  items: CreateSOItemInput[];
}

export async function getFormOptions() {
  try {
    // Fungsi "use server" adalah endpoint POST publik: tanpa penjaga ini
    // siapa pun, bahkan tanpa login, dapat memanggilnya (NF-2/NF-3, §4.2 — buat SO: hanya Owner & Sales).
    await requireRole(["owner", "sales"]);

    const listCustomer = await db
      .select({ id: customers.id, nama: customers.nama })
      .from(customers);

    const listProduct = await db
      .select({
        id: products.id,
        nama: products.nama,
        hargaJual: products.hargaJual,
        stok: products.stokSaatIni,
      })
      .from(products)
      .where(eq(products.aktif, true)); // sama seperti form PO

    return {
      success: true,
      customers: listCustomer,
      products: listProduct,
    };
  } catch (error) {
    console.error("Gagal mengambil master data:", error);
    return { success: false, customers: [], products: [] };
  }
}

export async function createSO(data: CreateSOPayload) {
  try {
    const sesi = await requireRole(["owner", "sales"]);

    const parsed = skemaSO.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
    }
    const input = parsed.data;

    const totalQtyPerProduk = new Map<number, number>();
    for (const item of input.items) {
      totalQtyPerProduk.set(item.productId, (totalQtyPerProduk.get(item.productId) || 0) + item.qty);
    }

    const dbProducts = await db
      .select({
        id: products.id,
        nama: products.nama,
        stok: products.stokSaatIni,
        hargaJual: products.hargaJual,
        aktif: products.aktif,
      })
      .from(products)
      .where(inArray(products.id, Array.from(totalQtyPerProduk.keys())));
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    for (const [prodId, totalQtyDiminta] of totalQtyPerProduk.entries()) {
      const produkDb = productMap.get(prodId);
      if (!produkDb || !produkDb.aktif) {
        return { success: false, error: "Salah satu produk tidak ditemukan atau sudah tidak aktif." };
      }
      const stokTersedia = Number(produkDb.stok || 0);
      if (totalQtyDiminta > stokTersedia) {
        return {
          success: false,
          error: `Jumlah stok tidak mencukupi untuk produk "${produkDb.nama}" (Tersedia: ${stokTersedia}, Diminta: ${totalQtyDiminta}).`,
        };
      }
    }

    // Harga dan total dihitung server dari harga jual di database (dalam sen),
    // bukan dari angka kiriman browser yang dapat dimanipulasi.
    const baris = input.items.map((item) => {
      const harga = productMap.get(item.productId)!.hargaJual;
      const qty = item.qty.toFixed(2);
      return { productId: item.productId, qty, harga, subtotal: subtotalItem(qty, harga) };
    });
    const totalNilai = Number(totalItem(baris.map((b) => b.subtotal)));

    const metode = input.metodePembayaran;
    const uangDiterima = metode === "cash" ? input.uangDiterima : 0;

    if (metode === "cash" && uangDiterima < totalNilai) {
      return {
        success: false,
        error: "Nominal uang cash pelanggan kurang dari total tagihan Sales Order.",
      };
    }

    const rawBayarAwal = input.bayarAwal;
    if (metode === "utang" && rawBayarAwal >= totalNilai) {
      return {
        success: false,
        error:
          "Bayar awal tidak boleh sama dengan atau melebihi total tagihan untuk skema pembayaran utang.",
      };
    }

    const uangKembalian = metode === "cash" ? Math.max(0, uangDiterima - totalNilai) : 0;
    const jumlahCicilan = metode === "utang" ? input.jumlahCicilan : 1;
    const tenggat = metode === "utang" ? input.tenggat ?? null : null;
    const bayarAwal = metode === "utang" ? rawBayarAwal : 0;
    const sisaPiutang = Math.max(0, totalNilai - bayarAwal);

    let nomorSO = "";

    await db.transaction(async (tx) => {
      nomorSO = await generateDocNumber(tx, "SO");

      const [newSo] = await tx
        .insert(salesOrders)
        .values({
          nomor: nomorSO,
          customerId: input.customerId,
          tanggal: input.tanggal,
          status: "draft",
          total: String(totalNilai),
          metodePembayaran: metode,
          uangDiterima: String(uangDiterima),
          uangKembalian: String(uangKembalian),
          jumlahCicilan,
          tenggat,
          bayarAwal: String(bayarAwal),
          dibuatOleh: sesi.userId, // pembuat sesungguhnya, bukan dipaku ke id 1
        })
        .returning({ id: salesOrders.id });

      const itemsToInsert = baris.map((b) => ({
        soId: newSo!.id,
        productId: b.productId,
        qty: b.qty,
        hargaSatuan: b.harga,
        subtotal: formatDesimal(b.subtotal),
      }));

      await tx.insert(salesOrderItems).values(itemsToInsert);

      await logAudit(tx, {
        userId: sesi.userId,
        aksi: "create",
        entitas: "sales_orders",
        entitasId: newSo!.id,
        detail: { nomor: nomorSO, total: totalNilai, metode },
      });
    });

    revalidatePath("/penjualan/so");
    return {
      success: true,
      nomor: nomorSO,
      pembayaran: {
        metodePembayaran: metode,
        uangDiterima,
        uangKembalian,
        jumlahCicilan,
        tenggat,
        bayarAwal,
        sisaPiutang,
      },
    };
  } catch (error) {
    console.error("Gagal menyimpan Sales Order:", error);
    return { success: false, error: "Terjadi kesalahan sistem saat menyimpan data." };
  }
}