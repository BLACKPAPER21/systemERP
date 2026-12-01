"use server";

/* Server actions CRUD Pelanggan — wilayah M1 (NF-3, NF-4, NF-10). */

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { customers } from "@/db/schema";
import { requireRole } from "@/lib/auth-guard";
import { logAudit } from "@/services/audit";
import { skemaPelanggan } from "@/lib/validations/master";
import type { AksiHasil } from "@/lib/aksi";

/**
 * Membuat kode pelanggan otomatis.
 * Format: CUS-001, CUS-002, CUS-003, dst.
 */
function buatKodePelanggan(kodeList: string[]): string {
  const nomorTerbesar = kodeList.reduce((max, kode) => {
    const cocok = kode.match(/^CUS-(\d+)$/);

    if (!cocok) return max;

    return Math.max(max, Number(cocok[1]));
  }, 0);

  return `CUS-${String(nomorTerbesar + 1).padStart(3, "0")}`;
}

/**
 * Mengambil kode pelanggan berikutnya.
 * Fungsi ini dipanggil oleh mitra-form.tsx
 * ketika pengguna membuka Tambah Pelanggan.
 */
export async function ambilKodePelangganBerikutnya(): Promise<string> {
  await requireRole(["owner", "sales"]);

  const data = await db
    .select({
      kode: customers.kode,
    })
    .from(customers);

  return buatKodePelanggan(
    data.map((item) => item.kode)
  );
}

/**
 * Menyimpan pelanggan baru atau mengubah pelanggan.
 */
export async function simpanPelanggan(
  id: number | null,
  raw: {
    kode: string;
    nama: string;
    telepon: string;
    alamat: string;
    aktif: boolean;
  },
): Promise<AksiHasil> {
  const sesi = await requireRole(["owner", "sales"]);

  // Validasi data.
  // Kode final tetap dibuat ulang oleh server ketika menyimpan.
  const parsed = skemaPelanggan.safeParse({
    ...raw,
    kode: id === null
      ? (raw.kode?.trim() || "CUS-001")
      : raw.kode,
  });

  if (!parsed.success) {
    return {
      ok: false,
      pesan:
        parsed.error.issues[0]?.message ?? "Data tidak valid.",
    };
  }

  const v = parsed.data;

  if (id === null) {
    // Transaksi untuk membuat kode dan menyimpan pelanggan.
    await db.transaction(async (tx) => {

      // Mengunci proses pembuatan kode agar tidak ganda.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(928374)`
      );

      // Mengambil kode pelanggan yang sudah tersimpan.
      const data = await tx
        .select({
          kode: customers.kode,
        })
        .from(customers);

      // Membuat kode pelanggan berikutnya.
      const kodeBaru = buatKodePelanggan(
        data.map((item) => item.kode)
      );

      // Menyimpan pelanggan ke database.
      const [baris] = await tx
        .insert(customers)
        .values({
          kode: kodeBaru,
          nama: v.nama,
          telepon: v.telepon || null,
          alamat: v.alamat || null,
          aktif: v.aktif,
        })
        .returning({
          id: customers.id,
        });

      // Mencatat aktivitas pembuatan pelanggan.
      await logAudit(tx, {
        userId: sesi.userId,
        aksi: "create",
        entitas: "customers",
        entitasId: baris!.id,
        detail: {
          kode: kodeBaru,
          nama: v.nama,
        },
      });
    });

  } else {
    // Mengubah data pelanggan.
    // Kode lama tidak ikut diubah.
    await db.transaction(async (tx) => {

      await tx
        .update(customers)
        .set({
          nama: v.nama,
          telepon: v.telepon || null,
          alamat: v.alamat || null,
          aktif: v.aktif,
        })
        .where(eq(customers.id, id));

      // Mencatat aktivitas perubahan pelanggan.
      await logAudit(tx, {
        userId: sesi.userId,
        aksi: "update",
        entitas: "customers",
        entitasId: id,
        detail: {
          kode: v.kode,
          nama: v.nama,
          aktif: v.aktif,
        },
      });
    });
  }

  // Memperbarui halaman Master Pelanggan.
  revalidatePath("/master/pelanggan");

  return {
    ok: true,
    pesan: "Pelanggan tersimpan.",
  };
}