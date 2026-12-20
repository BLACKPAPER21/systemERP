/* Panduan penggunaan — milik M1.
 * Menjelaskan alur kerja tiap proses bisnis dalam bahasa awam, dengan tautan
 * langsung ke halaman terkait. Siapa-mengerjakan-apa mengikuti requireRole()
 * di server action masing-masing modul; perbarui di sini bila itu berubah.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { pageAccess, type Peran } from "@/lib/auth-guard";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { PageHeader } from "@/components/shared/page-header";
import { PERAN_LABEL } from "@/lib/rute";

export const metadata = { title: "Panduan Penggunaan | SystemERP" };

interface Tugas {
  label: string;
  href: string;
}

const TUGAS_PERAN: Record<Peran, Tugas[]> = {
  owner: [
    { label: "Lihat ringkasan usaha hari ini", href: "/" },
    { label: "Buat & setujui pesanan pembelian", href: "/pembelian/po" },
    { label: "Lihat laporan laba rugi & neraca", href: "/keuangan/laporan" },
    { label: "Tambah pengguna untuk karyawan", href: "/master/pengguna" },
  ],
  gudang: [
    { label: "Catat barang datang dari supplier", href: "/pembelian/grn" },
    { label: "Cek produk yang stoknya menipis", href: "/persediaan/peringatan-stok" },
    { label: "Lakukan stock opname (hitung fisik)", href: "/persediaan/stock-opname" },
    { label: "Lihat riwayat keluar-masuk barang", href: "/persediaan/kartu-stok" },
  ],
  sales: [
    { label: "Buat pesanan penjualan baru", href: "/penjualan/so/buat" },
    { label: "Konfirmasi pesanan & terbitkan invoice", href: "/penjualan/so" },
    { label: "Tambah atau ubah data pelanggan", href: "/master/pelanggan" },
  ],
  keuangan: [
    { label: "Catat pembayaran dari pelanggan", href: "/keuangan/pembayaran" },
    { label: "Bayar hutang ke supplier", href: "/keuangan/pembayaran" },
    { label: "Catat pengeluaran operasional", href: "/keuangan/beban" },
    { label: "Lihat laporan keuangan", href: "/keuangan/laporan" },
  ],
};

interface Langkah {
  judul: string;
  isi: string;
  oleh: string;
  href?: string;
}

const ALUR: { judul: string; ringkas: string; langkah: Langkah[] }[] = [
  {
    judul: "Menjual barang ke pelanggan",
    ringkas: "Dari pesanan sampai uang diterima. Stok baru berkurang saat invoice terbit.",
    langkah: [
      { judul: "Buat pesanan", isi: "Pilih pelanggan dan produk, lalu pilih bayar tunai atau utang. Pesanan tersimpan sebagai Draft.", oleh: "Pemilik / Sales", href: "/penjualan/so/buat" },
      { judul: "Konfirmasi", isi: "Buka pesanan, periksa isinya, lalu tekan Konfirmasi. Pesanan siap dibuatkan invoice.", oleh: "Pemilik / Sales", href: "/penjualan/so" },
      { judul: "Terbitkan invoice", isi: "Invoice dibuat dan stok gudang otomatis dipotong. Jurnal penjualan tercatat sendiri.", oleh: "Pemilik / Sales", href: "/penjualan/so" },
      { judul: "Terima pembayaran", isi: "Untuk penjualan utang, catat setiap pembayaran pelanggan sampai lunas.", oleh: "Pemilik / Keuangan", href: "/keuangan/pembayaran" },
    ],
  },
  {
    judul: "Membeli barang dari supplier",
    ringkas: "Dari pesanan pembelian sampai hutang dilunasi. Stok bertambah saat penerimaan diposting.",
    langkah: [
      { judul: "Buat pesanan pembelian (PO)", isi: "Pilih supplier, produk, jumlah, dan harga. PO tersimpan sebagai Draft.", oleh: "Pemilik", href: "/pembelian/po/buat" },
      { judul: "Setujui PO", isi: "Setelah disetujui, PO siap dikirim ke supplier dan barang boleh diterima.", oleh: "Pemilik", href: "/pembelian/po" },
      { judul: "Catat barang datang", isi: "Saat barang tiba, buat penerimaan barang dari PO tersebut. Boleh sebagian dulu.", oleh: "Staf Gudang", href: "/pembelian/grn/buat" },
      { judul: "Posting penerimaan", isi: "Stok bertambah, harga pokok diperbarui, dan hutang ke supplier tercatat.", oleh: "Staf Gudang", href: "/pembelian/grn" },
      { judul: "Bayar hutang", isi: "Lunasi hutang supplier lewat menu Pembayaran.", oleh: "Pemilik / Keuangan", href: "/pembelian/hutang" },
    ],
  },
  {
    judul: "Menghitung stok fisik (stock opname)",
    ringkas: "Menyamakan stok di sistem dengan jumlah barang di rak.",
    langkah: [
      { judul: "Buat dokumen opname", isi: "Dokumen baru langsung terbuka. Stok di sistem belum berubah selama masih Draft.", oleh: "Pemilik / Staf Gudang", href: "/persediaan/stock-opname/baru" },
      { judul: "Catat hasil hitungan", isi: "Pilih produk dan isi jumlah fisiknya; selisih dengan sistem langsung terlihat. Salah input? Hapus barisnya lalu catat ulang.", oleh: "Pemilik / Staf Gudang", href: "/persediaan/stock-opname" },
      { judul: "Posting", isi: "Stok produk yang berselisih disesuaikan dan tercatat di kartu stok sebagai penyesuaian.", oleh: "Pemilik / Staf Gudang", href: "/persediaan/stock-opname" },
    ],
  },
  {
    judul: "Mencatat pengeluaran",
    ringkas: "Listrik, gaji, sewa, dan biaya lain di luar pembelian barang.",
    langkah: [
      { judul: "Catat beban", isi: "Isi tanggal, keterangan, dan jumlah. Jurnal kas keluar terbentuk otomatis.", oleh: "Pemilik / Keuangan", href: "/keuangan/beban" },
      { judul: "Cek laporan", isi: "Beban langsung mengurangi laba di laporan laba rugi.", oleh: "Pemilik / Keuangan", href: "/keuangan/laporan" },
    ],
  },
];

const ISTILAH: [string, string][] = [
  ["Draft", "Masih bisa diubah atau dihapus. Belum memengaruhi stok maupun keuangan."],
  ["Disetujui / Dikonfirmasi", "Sudah dikunci dan siap diproses ke tahap berikutnya."],
  ["Posting / Tercatat", "Sudah final: stok dan jurnal akuntansi sudah diperbarui."],
  ["PO", "Purchase Order — pesanan pembelian ke supplier."],
  ["GRN", "Goods Receipt — bukti penerimaan barang dari supplier."],
  ["SO", "Sales Order — pesanan penjualan dari pelanggan."],
  ["HPP", "Harga pokok penjualan — modal rata-rata dari barang yang terjual."],
  ["Tema terang / gelap", "Tekan ikon bulan / matahari di kanan atas. Pilihan tersimpan di browser ini."],
];

export default async function PanduanPage() {
  const akses = await pageAccess(["owner", "gudang", "sales", "keuangan"]);
  if (!akses.ok) return <AksesDitolak pesan={akses.pesan} />;
  const peran = akses.sesi.peran;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader
        judul="Panduan Penggunaan"
        deskripsi="Cara memakai SystemERP sehari-hari, langkah demi langkah."
      />

      <section className="rounded-xl border bg-primary p-6 text-primary-foreground shadow-sm">
        <p className="text-sm opacity-80">Anda masuk sebagai {PERAN_LABEL[peran]}</p>
        <h2 className="mt-1 text-lg font-semibold">Pekerjaan utama Anda</h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {TUGAS_PERAN[peran].map((t) => (
            <li key={t.label}>
              <Link
                href={t.href}
                className="flex items-center justify-between gap-3 rounded-lg bg-white/10 px-4 py-3 text-sm font-medium transition-colors hover:bg-white/20"
              >
                {t.label}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Alur kerja</h2>
        {ALUR.map((a) => (
          <details key={a.judul} className="group rounded-xl border bg-card shadow-sm" open={a === ALUR[0]}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5">
              <span>
                <span className="block font-medium">{a.judul}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{a.ringkas}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <ol className="space-y-0 border-t px-5 py-4">
              {a.langkah.map((l, i) => (
                <li key={l.judul} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < a.langkah.length - 1 ? (
                    <span aria-hidden className="absolute left-[13px] top-8 h-[calc(100%-2rem)] w-px bg-border" />
                  ) : null}
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-sm font-medium">
                      {l.href ? (
                        <Link href={l.href} className="hover:text-primary hover:underline">
                          {l.judul}
                        </Link>
                      ) : (
                        l.judul
                      )}
                      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                        {l.oleh}
                      </span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{l.isi}</p>
                  </div>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="text-base font-semibold">Arti istilah</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {ISTILAH.map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm font-medium">{k}</dt>
              <dd className="text-sm text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
