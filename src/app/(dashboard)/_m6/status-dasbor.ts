/* Pilihan dashboard (periode, cari, jenis, halaman) disimpan di cookie httpOnly,
 * bukan di URL, supaya address bar tetap bersih. Nilai cookie bisa diubah
 * pengguna, jadi selalu dirapikan ulang dengan daftar nilai yang diizinkan.
 */
import { cookies } from "next/headers";

import { PERIODE_BAWAAN, parsePeriode, type KodePeriode } from "./periode";

export const KUKI_DASBOR = "dasbor";

export const JENIS_TRANSAKSI = [
  { kode: "semua", label: "Semua jenis" },
  { kode: "invoice", label: "Invoice penjualan" },
  { kode: "pembayaran", label: "Pembayaran" },
  { kode: "jurnal", label: "Jurnal" },
  { kode: "penerimaan", label: "Penerimaan barang" },
  { kode: "so", label: "Pesanan penjualan" },
  { kode: "po", label: "Pesanan pembelian" },
] as const;

export type KodeJenis = (typeof JENIS_TRANSAKSI)[number]["kode"];

export type StatusDasbor = {
  periode: KodePeriode;
  q: string;
  jenis: KodeJenis;
  halaman: number;
};

export function rapikanStatus(x: Partial<Record<keyof StatusDasbor, unknown>>): StatusDasbor {
  const jenis = typeof x.jenis === "string" ? x.jenis : "";
  return {
    periode: parsePeriode(x.periode),
    q: typeof x.q === "string" ? x.q.trim().slice(0, 100) : "",
    jenis: JENIS_TRANSAKSI.some((j) => j.kode === jenis) ? (jenis as KodeJenis) : "semua",
    halaman: Math.min(10_000, Math.max(1, Math.trunc(Number(x.halaman)) || 1)),
  };
}

export async function bacaStatusDasbor(): Promise<StatusDasbor> {
  const mentah = (await cookies()).get(KUKI_DASBOR)?.value;
  try {
    return rapikanStatus(mentah ? JSON.parse(mentah) : {});
  } catch {
    return rapikanStatus({ periode: PERIODE_BAWAAN });
  }
}
