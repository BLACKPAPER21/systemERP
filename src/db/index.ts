/* Koneksi DB untuk Next.js (baca DATABASE_URL dari .env.local secara otomatis)
 * serta untuk skrip (seed) melalui dotenv.
 * Pool tunggal dipakai ulang pada hot-reload Next.js.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { CacheMemori } from "./cache";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  pool: Pool | undefined;
};

// PGlite bawaan proyek hanya memiliki satu koneksi; batasi pool lokal agar
// transaksi bersamaan tidak berbagi satu sesi dan saling menimpa. Pada server
// PostgreSQL biasa jumlah koneksi dapat ditentukan melalui DB_POOL_MAX.
function poolSize(): number {
  const configured = Number(process.env.DB_POOL_MAX);
  if (Number.isInteger(configured) && configured >= 1 && configured <= 100) return configured;
  try {
    const host = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/postgres").hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]" ? 1 : 20; // ponytail: 20 = dashboard (17 kueri paralel) muat dalam satu putaran; naikkan via DB_POOL_MAX bila halaman lain lebih berat
  } catch {
    return 10;
  }
}

/* Membuka koneksi baru ke Neon butuh TCP + TLS + autentikasi: ~2,7 detik
 * dari Indonesia ke us-east-2, sementara satu query di koneksi yang sudah
 * terbuka hanya ~0,3 detik. Bawaan `pg` menutup koneksi yang menganggur
 * 10 detik, sehingga hampir setiap perpindahan halaman — pengguna membaca
 * lebih lama dari itu — membayar ongkos membuka koneksi lagi.
 *
 * Koneksi dibiarkan hidup 5 menit, selaras dengan Neon yang menidurkan
 * compute setelah 5 menit tanpa aktivitas. Pooler Neon (PgBouncer) sanggup
 * menampung ribuan koneksi klien, jadi menahan 10 koneksi tidak membebani.
 */
const IDLE_MS = 5 * 60 * 1000;

export const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: poolSize(),
    idleTimeoutMillis: IDLE_MS,
    // Cegah router/NAT memutus koneksi yang diam tanpa sepengetahuan pool.
    keepAlive: true,
    ssl: process.env.DATABASE_URL?.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

const cache = new CacheMemori();

export const db = drizzle(pool, { schema, cache });

// Transaksi ditandai agar cache mati di dalamnya (lihat cache.ts aturan 2 & 3).
const transaksiAsli = db.transaction.bind(db);
db.transaction = ((kerja, config) =>
  cache.dalamTransaksi(() => transaksiAsli(kerja, config))) as typeof db.transaction;

/* Semua fungsi layanan lintas modul menerima `tx` sebagai parameter pertama
 * dan TIDAK membuka transaksi sendiri (K-3). Batas transaksi ditentukan
 * pemanggil lewat db.transaction() — syarat AB-12.
 */
export type Transaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

/** Helper: membungkus pekerjaan dalam satu transaksi atomik (NF-8 / AB-12). */
export function withTransaction<T>(
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => work(tx));
}
