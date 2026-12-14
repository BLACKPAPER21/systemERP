# SystemERP — Sistem ERP Terintegrasi untuk UMKM Retail/Distribusi

Enam modul, satu basis data. Awalnya dikerjakan enam kelompok secara paralel
(lihat [Kontribusi](#kontribusi)); kini seluruh modul dipelihara oleh satu
pengembang. Sumber kebenaran: `docs/PRD.md`.

## Status modul

| Modul | Lingkup | Status |
|:-----:|---------|--------|
| **M1** | Master data, RBAC, log audit, layanan bersama | Berjalan |
| **M2** | Pembelian — PO, penerimaan barang (GRN), dan hutang | Berjalan — lihat [panduan M2](docs/M2-PEMBELIAN.md) |
| **M3** | Persediaan — kartu stok, saldo stok, peringatan stok, stock opname, HPP rata-rata | Berjalan |
| **M4** | Penjualan — SO, invoice, penjualan tunai dan utang (DP + cicilan) | Berjalan — lihat [catatan terbuka](#catatan-terbuka) |
| **M5** | Keuangan — jurnal, buku besar, beban, laporan, pembayaran | Berjalan (`docs/M5-KEUANGAN.md`) |
| **M6** | Dashboard manajerial & penelusuran jurnal | Berjalan |

Panduan pengguna untuk semua peran: halaman `/panduan` dan `docs/PANDUAN-PENGGUNA.md`.

## Modul M2 — Pembelian

Modul M2 mendukung proses pembelian dari pembuatan pesanan kepada supplier
hingga pencatatan penerimaan barang dan pemantauan hutang. Modul ini memakai
basis data dan layanan bersama SystemERP.

- **Pesanan pembelian (PO):** membuat dan mengubah draft, melihat detail,
  memfilter daftar berdasarkan supplier atau status, menyetujui, dan membatalkan
  PO yang belum memiliki penerimaan.
- **Penerimaan barang (GRN):** mencatat penerimaan sebagian atau seluruhnya
  berdasarkan PO yang disetujui. Draft dapat diubah atau dihapus sebelum
  diposting; jumlah pada draft mencadangkan sisa kuantitas PO.
- **Stok dan jurnal:** saat GRN diposting, sistem mencatat stok masuk,
  memperbarui harga pokok rata-rata, dan membuat jurnal persediaan serta hutang
  dalam satu transaksi.
- **Hutang supplier:** menampilkan penerimaan yang sudah diposting dan belum
  lunas. Pelunasan penuh dilakukan melalui modul Keuangan (M5).

Panduan alur penggunaan, hak akses, konfigurasi, dan pengujian tersedia di
[Panduan M2 — Pembelian](docs/M2-PEMBELIAN.md).

## Kontribusi

Pembagian modul pada tahap awal pengerjaan:

| Kontributor | Modul |
|-------------|-------|
| [BLACKPAPER21](https://github.com/BLACKPAPER21) | M1 — Master data dan layanan bersama |
| [musaytir](https://github.com/musaytir) | M2 — Pembelian dan integrasi PO, GRN, stok, jurnal, serta hutang |
| [ianfjrianto](https://github.com/ianfjrianto) | M4 — Penjualan |
| [ur-ran](https://github.com/ur-ran) | M5 — Keuangan |
| [NejadProgram](https://github.com/NejadProgram) | M6 — Dashboard dan penelusuran jurnal |

## Tumpukan teknologi

| Lapisan | Teknologi |
|---------|-----------|
| Kerangka | Next.js 16 (App Router), React 19 |
| Bahasa | TypeScript (strict) |
| Antarmuka | Tailwind CSS 4 + shadcn/ui (komponen di `src/components/ui/`) |
| Data | Drizzle ORM + drizzle-kit, driver `pg` (Pool — mendukung `db.transaction()`, syarat AB-12) |
| Basis data | PostgreSQL di Neon |
| Validasi | Zod (sisi server — NF-4) |
| Autentikasi | Auth.js credentials — `next-auth@5.0.0-beta.32` (kombinasi stabil yang didukung Next 16; versi pra-v5 tidak mendukung Next 16) |
| Lain-lain | bcryptjs (hash sandi — NF-1), recharts (siap pakai untuk M6/M5), lucide-react + clsx/tailwind-merge/cva (dependensi standar shadcn/ui), tw-animate-css (animasi Tailwind 4), tsx + dotenv (menjalankan seed/migrasi) |

## Setup lokal

Salin `.env.example` menjadi `.env.local`, lalu isi:

```ini
DATABASE_URL=postgresql://...        # Neon, atau PostgreSQL lokal
AUTH_SECRET=...                      # contoh: openssl rand -base64 32
```

```sh
npm i            # pasang dependensi
npm run db:push  # terapkan skema ke basis data
npm run db:seed  # KHUSUS database demo BARU: hapus semua data dan isi data contoh + jurnal J0
npm run dev      # buka http://localhost:3000
```

> **Peringatan:** `db:seed` menjalankan `TRUNCATE ... CASCADE` dan menghapus data seluruh modul. Jangan jalankan pada database yang berisi data penting. Cadangkan database sebelum perubahan skema.

Skrip tersedia: `dev`, `db:local`, `build`, `start`, `db:generate`, `db:push`,
`db:seed`, `uji:posting`.

Setelah mengubah skema di `src/db/schema/`, jalankan `npm run db:push` ke setiap
database yang dipakai (Neon dan lokal). Aplikasi akan gagal saat menulis ke
kolom yang belum ada.

### Akses dari perangkat lain di jaringan

`next dev` memblokir aset `/_next/*` bagi alamat yang tidak terdaftar, sehingga
JavaScript tidak termuat dan form login hanya memuat ulang halaman. Bila
membuka aplikasi lewat IP LAN (misalnya `http://192.168.x.x:3000`), tambahkan
IP tersebut ke `allowedDevOrigins` di `next.config.ts` lalu jalankan ulang
`npm run dev`. Akses lewat `http://localhost:3000` tidak terdampak.

### Tanpa Neon — PostgreSQL lokal di dalam proses

`npm run db:local` menjalankan PGlite sebagai server protokol-wire PostgreSQL di
`127.0.0.1:5432` (data tersimpan di `.pgdata/`, sudah di-gitignore). Berguna
untuk mengembangkan tanpa koneksi internet. Jalankan di terminal terpisah, lalu
arahkan `DATABASE_URL` ke sana:

```ini
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres
```

Setelah itu `npm run db:push`; jalankan `npm run db:seed` hanya pada database demo baru. PGlite hanya mendukung satu koneksi: pool aplikasi pada localhost dibatasi satu koneksi. Jangan menjalankan perintah database lain bersamaan dengan aplikasi; untuk penggunaan multi-pengguna gunakan PostgreSQL/Neon. Pada PostgreSQL lokal sungguhan, `DB_POOL_MAX` dapat diatur jika diperlukan.

> `.env.local` **tidak pernah di-commit** — `.gitignore` memblokir `.env*` (NF-6).

### Menjalankan build produksi secara lokal

`next start` berjalan dalam mode produksi, dan Auth.js menolak host yang tidak
dipercaya (`UntrustedHost`) sehingga semua rute `/api/auth/*` membalas 500.
Tambahkan alamat yang dipakai ke `.env.local`:

```ini
AUTH_URL=http://127.0.0.1:3000
```

Di `next dev` hal ini tidak diperlukan. Saat dideploy, setel `AUTH_URL` ke
domain sebenarnya.

## Kredensial demo (dibuat oleh seed)

| Peran | Email | Kata sandi |
|-------|-------|-----------|
| Owner | `owner@demo.id` | `demo123` |
| Staf Gudang | `gudang@demo.id` | `demo123` |
| Kasir / Sales | `sales@demo.id` | `demo123` |
| Staf Keuangan | `keuangan@demo.id` | `demo123` |

Matriks hak akses per halaman mengikuti PRD §4.2; pemeriksaan dilakukan
server-side pada setiap Server Action (NF-3) — menyembunyikan tombol saja
tidak cukup.

## Halaman yang sudah berjalan

| Rute | Modul | Peran yang diizinkan |
|------|:-----:|----------------------|
| `/` — Dashboard manajerial | M6 | owner, keuangan |
| `/jurnal/[id]` — penelusuran jurnal ke dokumen sumber | M6 | owner, keuangan |
| `/master/produk`, `/supplier`, `/pelanggan`, `/akun` | M1 | sesuai PRD §4.2 |
| `/master/pengguna` | M1 | owner |
| `/audit` — log audit | M1 | owner |
| `/pembelian/po` — PO, detail, buat/ubah | M2 | owner (buat/ubah/setujui/batal); gudang dan keuangan (lihat) |
| `/pembelian/grn` — GRN, detail, buat/ubah/posting | M2 | gudang (buat/ubah/posting); owner dan keuangan (lihat) |
| `/pembelian/hutang` — daftar hutang supplier | M2 | owner, keuangan |
| `/penjualan/so` — daftar SO | M4 | keempat peran (lihat) |
| `/penjualan/so/buat` | M4 | owner, sales |
| `/penjualan/so/[id]` — detail & konfirmasi SO | M4 | keempat peran (lihat) |
| `/penjualan/so/invoice` — faktur penjualan | M4 | owner, sales, keuangan |
| `/persediaan/kartu-stok`, `/saldo-stok`, `/peringatan-stok` | M3 | keempat peran (lihat) |
| `/persediaan/stock-opname` — daftar, detail, buat | M3 | owner, gudang |
| `/keuangan/jurnal`, `/buku-besar`, `/beban`, `/laporan`, `/pembayaran` | M5 | owner, keuangan |
| `/panduan` — panduan pengguna | — | keempat peran |
| `/login` | M1 | publik |

Tanpa sesi, `/` membalas 307 ke `/login` — penjagaan ada di
`(dashboard)/layout.tsx` (NF-2), bukan di halaman root.

## Layanan bersama

| Berkas | Isi | Dipakai |
|--------|-----|---------|
| `src/lib/auth-guard.ts` | `requireRole(roles)` — melempar galat bila sesi/peran tidak sah; `pageAccess(roles)` untuk halaman | Semua modul — panggil di baris pertama setiap Server Action (NF-3) |
| `src/services/numbering.ts` | `generateDocNumber(tx, prefix)` — format `PREFIKS/TAHUN/BULAN/0001`, reset per bulan, kunci baris `FOR UPDATE` | PO/GRN (M2), SO/INV (M4), JV/PAY (M5), OPN (M3) |
| `src/services/audit.ts` | `logAudit(tx, input)` — aksi create/update/post/cancel (NF-10) | Semua modul |
| `src/lib/format.ts` | `formatRupiah`, `formatTanggal` (DD/MM/YYYY), `formatAngka`, peta warna status NF-21 | Semua modul — jangan menulis format sendiri |
| `src/components/ui/status-badge.tsx` | Lencana status seragam | Semua modul |
| `src/components/shared/*` | `PageHeader`, `Pagination`, `FormDialog`, `MitraFormDialog`, `AksesDitolak` | Tata letak daftar seragam (NF-19) |

## Kontrak antarmodul

- **§7.2 — `src/services/stock.ts`**: `recordStockIn` (GRN), `recordStockOut`
  (invoice; menghitung HPP dari harga pokok rata-rata), dan `getAvailableStock`.
  Semuanya sudah diimplementasikan dan mencatat `stock_movements`.
- **§7.3 — `src/services/journal.ts`**: `createJournalEntry` memvalidasi
  keseimbangan, menerjemahkan kode akun, memberi nomor `JV`, dan menulis
  `journal_entries` + `journal_lines`. **Satu-satunya jalur tulis jurnal**;
  seed J0 pun melalui fungsi ini (aturan K-2).
- **§7.5 — `src/services/payment.ts`**: `bayarKeSuplier` (J2, memanggil
  `markGoodsReceiptPaid`) dan `terimaFromPelanggan` (J5, memanggil
  `markInvoicePaid`). Penerimaan dari pelanggan boleh sebagian (DP/cicilan),
  asal tidak melebihi sisa piutang; invoice menjadi lunas saat sisanya habis.
  `sisaPiutangSql` adalah rumus sisa piutang yang dipakai halaman Pembayaran
  dan dashboard.

### Alur penjualan

| Langkah | Fungsi | Jurnal |
|---------|--------|--------|
| Invoice dibuat dari SO berstatus *confirmed* | `generateInvoiceAndCutStock` | J3 D Piutang / K Penjualan; J4 D HPP / K Persediaan |
| SO utang dengan DP (`bayar_awal`) | DP dicatat sebagai penerimaan pertama saat invoice dibuat | J5 D Kas / K Piutang sebesar DP |
| Invoice tunai dicetak | `markCashInvoicePaidOnPrint` → `terimaFromPelanggan` | J5 D Kas / K Piutang sebesar total |
| Cicilan / pelunasan utang | halaman `/keuangan/pembayaran` → `terimaFromPelanggan` | J5 D Kas / K Piutang sebesar pembayaran |

### Aturan K-2 (dipertajam)

Tabel dan kolom berikut hanya boleh ditulis lewat fungsi layanannya, bukan
dengan `insert`/`update`/`delete`/SQL kasar langsung dari halaman atau aksi:

- `products.stok_saat_ini` & `products.harga_pokok_rata_rata` — semua tulis
  lewat `recordStockIn/Out`. Form master produk tidak memiliki input untuk
  keduanya (§8.2).
- `goods_receipts.status_bayar` hanya diubah lewat `markGoodsReceiptPaid()`;
  `invoices.status_bayar` hanya lewat `markInvoicePaid()` (§7.5).
- `stock_movements` dan `journal_lines` hanya lewat fungsi layanan pemiliknya
  (§7.2/§7.3) — termasuk di dalam seed.
- Baca (`SELECT`) ke tabel mana pun bebas (K-1), melalui query berparameter
  Drizzle (NF-5).

### Migrasi

Berkas migrasi ada di `drizzle/`. Setelah skema berubah, jalankan
`npm run db:push` ke setiap database (Neon dan lokal) dan cadangkan database
produksi terlebih dahulu.

## Pengujian

Uji yang menulis ke database ditandai di kolom "Database".

| Perintah | Yang diuji | Database |
|----------|------------|----------|
| `npm run uji:posting` | Invoice → stok keluar → HPP → jurnal J3/J4 | Mana saja — selalu di-rollback |
| `node --env-file=.env.local --import tsx tests/penjualan.ts` | Penjualan tunai; penjualan utang dengan DP dan cicilan; Piutang buku besar = sisa piutang invoice | Mana saja — selalu di-rollback |
| `node --import tsx tests/validasi-so.ts` | Skema Zod SO dan total dihitung server | Tidak perlu |
| `node --import tsx tests/cache.ts` | Aturan cache kueri: invalidasi per tabel, cache mati di transaksi, bacaan basi ditolak | Tidak perlu |
| `M2_TEST_DATABASE_RESET_OK=yes node --import tsx tests/m2-integration.ts` | PO → GRN → stok/HPP → jurnal → bayar supplier | **Hanya database uji** yang baru di-seed (mis. `npm run db:local`); datanya tertinggal permanen |

## Cache kueri

`src/db/cache.ts` menyimpan hasil SELECT di memori server selama 60 detik (Neon ~275 ms per kueri). Insert/update/delete lewat Drizzle otomatis menghapus cache tabel yang terkena, dan di dalam `db.transaction` cache tidak dipakai. Penulisan dari luar aplikasi (psql, seed, aplikasi lain) baru terlihat setelah paling lama 60 detik. Cache hanya hidup di satu proses: bila nanti dijalankan beberapa instance, ganti dengan cache bersama (mis. Redis).

## Catatan terbuka

| # | Hal | Akibat | Saran |
|:-:|-----|--------|-------|
| 1 | DP SO utang dibukukan pada tanggal invoice, bukan tanggal SO | Bila SO utang tidak pernah dibuatkan invoice, DP-nya tidak tercatat di Kas | Tambah akun "Uang Muka Penjualan" (liabilitas) dan bukukan DP saat SO dibuat |

## Struktur direktori

Lihat `docs/PRD.md` §11.3 — diikuti persis, di antaranya:
`src/app/(auth)/login`, `src/app/(dashboard)/**`, `src/components/ui` (shadcn),
`src/db/schema/{master,purchasing,inventory,sales,finance}.ts`,
`src/services/{numbering,audit,stock,journal,payment,purchasing}.ts`,
`src/lib/auth-guard.ts`, `src/lib/format.ts`, `src/lib/validations/`,
`tests/`, dan folder migrasi `drizzle/`.
