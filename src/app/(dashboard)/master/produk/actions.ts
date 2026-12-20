"use server";

/* Server actions CRUD Produk — wilayah M1.
 * NF-3: requireRole() dipanggil di baris pertama setiap aksi.
 * NF-4: validasi Zod di sisi server.
 * NF-10: setiap create/update tercatat logAudit().
 */
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { products } from "@/db/schema";
import { requireRole } from "@/lib/auth-guard";
import { logAudit } from "@/services/audit";
import { skemaProduk } from "@/lib/validations/master";
import type { AksiHasil } from "@/lib/aksi";

export async function simpanProduk(
  id: number | null,
  raw: {
    sku: string;
    nama: string;
    satuan: string;
    hargaJual: string;
    stokMinimum: string;
    aktif: boolean;
    tambahStok?: string;
  },
): Promise<AksiHasil> {
  const sesi = await requireRole(["owner"]);

  const parsed = skemaProduk.safeParse({
    ...raw,
    hargaJual: raw.hargaJual === "" ? undefined : raw.hargaJual,
    stokMinimum: raw.stokMinimum === "" ? undefined : raw.stokMinimum,
  });
  if (!parsed.success) {
    return { ok: false, pesan: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }
  const v = parsed.data;

  const rawTambahStok = raw.tambahStok?.trim() ?? "";
  let tambahStokAngka = 0;
  if (rawTambahStok !== "") {
    tambahStokAngka = Number(rawTambahStok.replace(",", "."));
    if (Number.isNaN(tambahStokAngka) || !Number.isFinite(tambahStokAngka)) {
      return { ok: false, pesan: "Jumlah tambah stok tidak valid." };
    }
    if (tambahStokAngka < 0) {
      return { ok: false, pesan: "Jumlah tambah stok tidak boleh negatif." };
    }
  }

  if (id === null) {
    const bentrok = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.sku, v.sku))
      .limit(1);
    if (bentrok.length > 0) {
      return { ok: false, pesan: `SKU '${v.sku}' sudah dipakai produk lain.` };
    }
    const [baris] = await db
      .insert(products)
      .values({
        sku: v.sku,
        nama: v.nama,
        satuan: v.satuan,
        hargaJual: v.hargaJual.toFixed(2),
        stokMinimum: v.stokMinimum.toFixed(2),
        aktif: v.aktif,
      })
      .returning({ id: products.id });

    await logAudit(db, {
      userId: sesi.userId,
      aksi: "create",
      entitas: "products",
      entitasId: baris!.id,
      detail: { sku: v.sku, nama: v.nama },
    });
  } else {
    const nilaiTambah = tambahStokAngka.toFixed(2);
    await db
      .update(products)
      .set({
        nama: v.nama,
        satuan: v.satuan,
        hargaJual: v.hargaJual.toFixed(2),
        stokMinimum: v.stokMinimum.toFixed(2),
        aktif: v.aktif,
        ...(tambahStokAngka > 0
          ? { stokSaatIni: sql`COALESCE(${products.stokSaatIni}, 0) + ${nilaiTambah}` }
          : {}),
      })
      .where(eq(products.id, id));

    await logAudit(db, {
      userId: sesi.userId,
      aksi: "update",
      entitas: "products",
      entitasId: id,
      detail: {
        sku: v.sku,
        nama: v.nama,
        aktif: v.aktif,
        ...(tambahStokAngka > 0 ? { tambahStok: nilaiTambah } : {}),
      },
    });
  }

  revalidatePath("/master/produk");
  return { ok: true, pesan: "Produk tersimpan." };
}
/* hapusProduk — hanya produk yang belum pernah dipakai transaksi.
 * Produk yang sudah muncul di PO/GRN/SO/kartu stok/opname harus tetap ada
 * agar riwayatnya utuh; untuk itu jalurnya menonaktifkan lewat tombol Ubah.
 */
export async function hapusProduk(id: number): Promise<AksiHasil> {
  const sesi = await requireRole(["owner"]);

  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, pesan: "ID produk tidak valid." };
  }

  const [target] = await db
    .select({ id: products.id, sku: products.sku, nama: products.nama })
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  if (!target) return { ok: false, pesan: "Produk tidak ditemukan." };

  const jejak = await db.execute<{ po: number; grn: number; so: number; kartu: number; opname: number }>(sql`
    SELECT
      (SELECT count(*) FROM purchase_order_items WHERE product_id = ${id}) AS po,
      (SELECT count(*) FROM goods_receipt_items  WHERE product_id = ${id}) AS grn,
      (SELECT count(*) FROM sales_order_items    WHERE product_id = ${id}) AS so,
      (SELECT count(*) FROM stock_movements      WHERE product_id = ${id}) AS kartu,
      (SELECT count(*) FROM stock_opname_items   WHERE product_id = ${id}) AS opname
  `);
  const j = jejak.rows[0];
  const rincian = [
    [j?.po, "pesanan pembelian"],
    [j?.grn, "penerimaan barang"],
    [j?.so, "pesanan penjualan"],
    [j?.kartu, "kartu stok"],
    [j?.opname, "stock opname"],
  ]
    .filter(([n]) => Number(n ?? 0) > 0)
    .map(([, label]) => label);

  if (rincian.length > 0) {
    return {
      ok: false,
      pesan: `Produk "${target.nama}" tidak dapat dihapus karena sudah dipakai di ${rincian.join(", ")}. Nonaktifkan saja lewat tombol Ubah agar tidak muncul lagi di transaksi baru.`,
    };
  }

  try {
    await db.delete(products).where(eq(products.id, id));
  } catch (err) {
    console.error("Gagal menghapus produk:", err);
    return { ok: false, pesan: "Produk gagal dihapus karena masih dirujuk data lain. Nonaktifkan saja lewat tombol Ubah." };
  }

  await logAudit(db, {
    userId: sesi.userId,
    aksi: "cancel",
    entitas: "products",
    entitasId: id,
    detail: { dihapus: true, sku: target.sku, nama: target.nama },
  });

  revalidatePath("/master/produk");
  return { ok: true, pesan: `Produk "${target.nama}" dihapus.` };
}
