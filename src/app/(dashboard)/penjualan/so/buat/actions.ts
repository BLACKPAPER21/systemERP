"use server";

import { db } from "@/db";
import { salesOrders, salesOrderItems } from "@/db/schema/sales";
import { customers, products } from "@/db/schema/master";
import { inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth-guard";
import { generateDocNumber } from "@/services/numbering";
import { logAudit } from "@/services/audit";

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

// 1. Mengambil data dari Modul Master & Inventory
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
      .from(products);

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

// 2. Menyimpan Transaksi SO dan Detail Itemnya (Database Transaction)
export async function createSO(data: CreateSOPayload) {
  try {
    const sesi = await requireRole(["owner", "sales"]);

    // Validasi stok di server sebelum transaksi
    const totalQtyPerProduk = new Map<number, number>();
    for (const item of data.items) {
      const prodId = Number(item.productId);
      const qty = Number(item.qty || 0);
      totalQtyPerProduk.set(prodId, (totalQtyPerProduk.get(prodId) || 0) + qty);
    }

    const productIds = Array.from(totalQtyPerProduk.keys());
    if (productIds.length > 0) {
      const dbProducts = await db
        .select({
          id: products.id,
          nama: products.nama,
          stok: products.stokSaatIni,
        })
        .from(products)
        .where(inArray(products.id, productIds));

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      for (const [prodId, totalQtyDiminta] of totalQtyPerProduk.entries()) {
        const produkDb = productMap.get(prodId);
        if (!produkDb) {
          return { success: false, error: "Salah satu produk tidak ditemukan di database." };
        }
        const stokTersedia = Number(produkDb.stok || 0);
        if (totalQtyDiminta > stokTersedia) {
          return {
            success: false,
            error: `Jumlah stok tidak mencukupi untuk produk "${produkDb.nama}" (Tersedia: ${stokTersedia}, Diminta: ${totalQtyDiminta}).`,
          };
        }
      }
    }

    const metode = data.metodePembayaran === "utang" ? "utang" : "cash";
    const totalNilai = Math.max(0, Number(data.total || 0));
    const uangDiterima =
      metode === "cash" ? Math.max(0, Number(data.uangDiterima || 0)) : 0;

    if (metode === "cash" && uangDiterima < totalNilai) {
      return {
        success: false,
        error: "Nominal uang cash pelanggan kurang dari total tagihan Sales Order.",
      };
    }

    const uangKembalian = metode === "cash" ? Math.max(0, uangDiterima - totalNilai) : 0;
    const jumlahCicilan =
      metode === "utang" ? Math.max(1, Number(data.jumlahCicilan || 1)) : 1;
    const tenggat = metode === "utang" ? data.tenggat || null : null;
    // Untuk Cash, bayarAwal disimpan 0 karena baru lunas setelah dikonfirmasi & invoice diterbitkan
    const bayarAwal =
      metode === "utang"
        ? Math.max(0, Math.min(Number(data.bayarAwal || 0), totalNilai))
        : 0;
    const sisaPiutang = Math.max(0, totalNilai - bayarAwal);

    let nomorSO = "";

    await db.transaction(async (tx) => {
      // Nomor berurut SO/2026/11/0001 dari penghitung M1 (§7.4, §9.7).
      // Baris penghitungnya dikunci FOR UPDATE, jadi dua kasir yang menyimpan
      // bersamaan tidak mungkin mendapat nomor yang sama — berbeda dengan
      // menghitung nomor terbesar dari tabel SO, yang bisa bentrok.
      nomorSO = await generateDocNumber(tx, "SO");

      const [newSo] = await tx
        .insert(salesOrders)
        .values({
          nomor: nomorSO,
          customerId: Number(data.customerId),
          tanggal: data.tanggal,
          status: "draft",
          total: String(totalNilai),
          metodePembayaran: metode,
          jumlahCicilan,
          tenggat,
          bayarAwal: String(bayarAwal),
          dibuatOleh: sesi.userId, // pembuat sesungguhnya, bukan dipaku ke id 1
        })
        .returning({ id: salesOrders.id });

      const itemsToInsert = data.items.map((item) => ({
        soId: newSo!.id,
        productId: Number(item.productId),
        qty: String(item.qty),
        hargaSatuan: String(item.harga),
        subtotal: String(item.subtotal),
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