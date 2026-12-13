/* MILIK M5 — Laporan Keuangan: Laba Rugi & Neraca (PRD §5.5, §13 skenario demo)
 * Peran: owner | keuangan
 *
 * Laba Rugi (periode dari–sampai):
 *   Pendapatan (4-100) − HPP (5-100) = Laba Kotor
 *   Laba Kotor − Beban Operasional (5-200) = Laba Bersih
 *
 * Neraca (per tanggal `sampai`):
 *   Aset = Kas (1-100) + Piutang (1-200) + Persediaan (1-300)
 *   Liabilitas = Hutang Usaha (2-100)
 *   Ekuitas = Modal (3-100) + Laba Ditahan (laba sebelum `dari`) + Laba Periode
 *   Uji Seimbang: Aset = Liabilitas + Ekuitas
 */
import Link from "next/link";
import { eq } from "drizzle-orm";
import { CheckCircle2, AlertTriangle } from "lucide-react";

import { db } from "@/db";
import { accounts, journalEntries, journalLines } from "@/db/schema";
import { pageAccess } from "@/lib/auth-guard";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { PageHeader } from "@/components/shared/page-header";
import { TombolCetak } from "@/components/shared/tombol-cetak";
import { formatRupiah, formatTanggal, hariIniIso } from "@/lib/format";

type Saldo = Record<string, number>; // kode → saldo (positif = sisi saldo normal)

const AKUN_LABA_RUGI = ["4-100", "5-100", "5-200"];

/* ponytail: semua baris jurnal diambil lalu disaring di JS — ringan untuk
 * data UMKM; pindahkan agregasi ke SQL (SUM ... GROUP BY) bila jurnal ribuan. */
async function hitungSaldo(dari: string, sampai: string) {
  const daftarAkun = await db.select().from(accounts);
  const baris = await db
    .select({
      accountId: journalLines.accountId,
      debit: journalLines.debit,
      kredit: journalLines.kredit,
      tanggal: journalEntries.tanggal,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id));

  const akunById = new Map(daftarAkun.map((a) => [a.id, a]));
  const kumulatif: Saldo = {}; // semua mutasi s.d. `sampai` → Neraca
  const periode: Saldo = {}; // mutasi dari..sampai → Laba Rugi
  for (const a of daftarAkun) {
    kumulatif[a.kode] = 0;
    periode[a.kode] = 0;
  }

  for (const b of baris) {
    const akun = akunById.get(b.accountId);
    if (!akun || b.tanggal > sampai) continue;
    const d = Number(b.debit);
    const k = Number(b.kredit);
    const nilai = akun.saldoNormal === "debit" ? d - k : k - d;
    kumulatif[akun.kode] += nilai;
    if (b.tanggal >= dari) periode[akun.kode] += nilai;
  }
  return { kumulatif, periode };
}

function labaDari(s: Saldo) {
  const pendapatan = s["4-100"] ?? 0;
  const hpp = s["5-100"] ?? 0;
  const beban = s["5-200"] ?? 0;
  return { pendapatan, hpp, labaKotor: pendapatan - hpp, beban, labaBersih: pendapatan - hpp - beban };
}

function persen(bagian: number, total: number) {
  if (total === 0) return "—";
  return `${((bagian / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}

/** Nilai laporan: negatif ditulis dalam kurung (konvensi akuntansi). */
function Rp({ nilai: mentah, className = "" }: { nilai: number; className?: string }) {
  const nilai = mentah || 0; // -0 → 0, agar tidak tampil "-Rp 0"
  const negatif = nilai < 0;
  return (
    <span className={`tabular-nums ${negatif ? "text-destructive" : ""} ${className}`}>
      {negatif ? `(${formatRupiah(Math.abs(nilai))})` : formatRupiah(nilai)}
    </span>
  );
}

function Baris({ label, kode, nilai, href }: { label: string; kode?: string; nilai: number; href?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 pl-4 text-sm">
      <span>
        {href ? (
          <Link href={href} className="hover:text-primary hover:underline print:no-underline">
            {label}
          </Link>
        ) : (
          label
        )}
        {kode ? <span className="ml-2 text-xs text-muted-foreground">{kode}</span> : null}
      </span>
      <Rp nilai={nilai} />
    </div>
  );
}

function Subtotal({ label, nilai, tegas = false }: { label: string; nilai: number; tegas?: boolean }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 border-t py-2.5 font-semibold ${
        tegas ? "border-double border-t-4 border-foreground/20 text-base" : "text-sm"
      }`}
    >
      <span>{label}</span>
      <Rp nilai={nilai} />
    </div>
  );
}

function Grup({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{judul}</p>
      <div className="divide-y divide-dashed">{children}</div>
    </div>
  );
}

function Kartu({ judul, sub, children }: { judul: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card shadow-sm print:break-inside-avoid print:shadow-none">
      <header className="border-b px-6 py-4">
        <h2 className="text-lg font-semibold">{judul}</h2>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </header>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}

const bukuBesar = (kode: string) => `/keuangan/buku-besar?akun=${kode}`;

export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const akses = await pageAccess(["owner", "keuangan"]);
  if (!akses.ok) return <AksesDitolak pesan={akses.pesan} />;

  const sp = await searchParams;
  const tglValid = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const hariIni = hariIniIso();
  const sampai = tglValid(sp.sampai) || hariIni;
  const dari = tglValid(sp.dari) || `${sampai.slice(0, 4)}-01-01`; // default: awal tahun berjalan

  const { kumulatif, periode } = await hitungSaldo(dari, sampai);

  // ===== LABA RUGI (periode) =====
  const lr = labaDari(periode);
  // Laba sebelum periode = laba kumulatif s.d. `sampai` − laba periode.
  const labaDitahan = labaDari(kumulatif).labaBersih - lr.labaBersih;

  // ===== NERACA (per `sampai`) =====
  const kas = kumulatif["1-100"] ?? 0;
  const piutang = kumulatif["1-200"] ?? 0;
  const persediaan = kumulatif["1-300"] ?? 0;
  const totalAset = kas + piutang + persediaan;
  const hutangUsaha = kumulatif["2-100"] ?? 0;
  const modal = kumulatif["3-100"] ?? 0;
  const totalEkuitas = modal + labaDitahan + lr.labaBersih;
  const totalPasiva = hutangUsaha + totalEkuitas;
  const selisih = totalAset - totalPasiva;
  const seimbang = Math.abs(selisih) < 1; // toleransi Rp 1

  const periodeTeks = `${formatTanggal(dari)} – ${formatTanggal(sampai)}`;
  const kelasInput =
    "h-10 rounded-lg border border-input bg-background px-3 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring/40";
  const tahun = sampai.slice(0, 4);
  const PRESET = [
    { label: "Bulan ini", dari: `${hariIni.slice(0, 7)}-01`, sampai: hariIni },
    { label: "Tahun ini", dari: `${hariIni.slice(0, 4)}-01-01`, sampai: hariIni },
    { label: `Tahun ${Number(tahun) - 1}`, dari: `${Number(tahun) - 1}-01-01`, sampai: `${Number(tahun) - 1}-12-31` },
  ];

  return (
    <div className="space-y-6">
      <div className="print:hidden">
      <PageHeader
        judul="Laporan Keuangan"
        deskripsi="Laba rugi untuk periode terpilih dan posisi keuangan (neraca) per tanggal akhir periode."
        aksi={<TombolCetak />}
      />
      </div>

      {/* Judul resmi — hanya tampil saat dicetak */}
      <div className="hidden text-center print:block">
        <p className="text-lg font-semibold">Laporan Keuangan</p>
        <p className="text-sm">Periode {periodeTeks}</p>
      </div>

      <form method="GET" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-sm print:hidden">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Dari tanggal</span>
          <input name="dari" type="date" defaultValue={dari} max={sampai} className={kelasInput} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Sampai tanggal</span>
          <input name="sampai" type="date" defaultValue={sampai} className={kelasInput} />
        </label>
        <button type="submit" className="h-10 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90">
          Tampilkan
        </button>
        <div className="flex flex-wrap gap-1.5 sm:ml-auto">
          {PRESET.map((p) => {
            const aktif = p.dari === dari && p.sampai === sampai;
            return (
              <Link
                key={p.label}
                href={`/keuangan/laporan?dari=${p.dari}&sampai=${p.sampai}`}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                  aktif ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
                }`}
              >
                {p.label}
              </Link>
            );
          })}
        </div>
      </form>

      {/* Ringkasan */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Pendapatan", nilai: lr.pendapatan, ket: `periode ${periodeTeks}` },
          { label: "Laba Bersih", nilai: lr.labaBersih, ket: `margin ${persen(lr.labaBersih, lr.pendapatan)}` },
          { label: "Kas & Bank", nilai: kas, ket: `per ${formatTanggal(sampai)}` },
          { label: "Total Aset", nilai: totalAset, ket: `per ${formatTanggal(sampai)}` },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border bg-card p-5 shadow-sm print:shadow-none">
            <p className="text-sm text-muted-foreground">{k.label}</p>
            <p className="mt-1 text-2xl font-semibold">
              <Rp nilai={k.nilai} />
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{k.ket}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2 print:grid-cols-1">
        <Kartu judul="Laba Rugi" sub={`Periode ${periodeTeks}`}>
          <Grup judul="Pendapatan">
            <Baris label="Pendapatan Penjualan" kode="4-100" nilai={lr.pendapatan} href={bukuBesar("4-100")} />
          </Grup>
          <Grup judul="Harga Pokok Penjualan">
            <Baris label="HPP Penjualan" kode="5-100" nilai={-lr.hpp} href={bukuBesar("5-100")} />
          </Grup>
          <Subtotal label="Laba Kotor" nilai={lr.labaKotor} />
          <Grup judul="Beban">
            <Baris label="Beban Operasional" kode="5-200" nilai={-lr.beban} href={bukuBesar("5-200")} />
          </Grup>
          <Subtotal label={lr.labaBersih < 0 ? "Rugi Bersih" : "Laba Bersih"} nilai={lr.labaBersih} tegas />
        </Kartu>

        <Kartu judul="Neraca" sub={`Per ${formatTanggal(sampai)}`}>
          <Grup judul="Aset">
            <Baris label="Kas & Bank" kode="1-100" nilai={kas} href={bukuBesar("1-100")} />
            <Baris label="Piutang Usaha" kode="1-200" nilai={piutang} href={bukuBesar("1-200")} />
            <Baris label="Persediaan Barang" kode="1-300" nilai={persediaan} href={bukuBesar("1-300")} />
          </Grup>
          <Subtotal label="Total Aset" nilai={totalAset} tegas />

          <Grup judul="Liabilitas">
            <Baris label="Hutang Usaha" kode="2-100" nilai={hutangUsaha} href={bukuBesar("2-100")} />
          </Grup>
          <Subtotal label="Total Liabilitas" nilai={hutangUsaha} />
          <Grup judul="Ekuitas">
            <Baris label="Modal Pemilik" kode="3-100" nilai={modal} href={bukuBesar("3-100")} />
            <Baris label="Laba Ditahan" nilai={labaDitahan} />
            <Baris label="Laba Periode Berjalan" nilai={lr.labaBersih} />
          </Grup>
          <Subtotal label="Total Ekuitas" nilai={totalEkuitas} />
          <Subtotal label="Total Liabilitas + Ekuitas" nilai={totalPasiva} tegas />

          <p
            className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
              seimbang ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
            }`}
          >
            {seimbang ? (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden /> Seimbang: total aset sama dengan liabilitas + ekuitas.
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4" aria-hidden /> Tidak seimbang, selisih {formatRupiah(Math.abs(selisih))}. Periksa Jurnal Umum.
              </>
            )}
          </p>
        </Kartu>
      </div>

      {/* Angka acuan skenario uji PRD §13 — untuk dosen/penguji, disembunyikan secara bawaan. */}
      <details className="rounded-xl border bg-card p-4 text-sm print:hidden">
        <summary className="cursor-pointer font-medium text-muted-foreground">Angka acuan skenario uji (untuk penguji)</summary>
        <ul className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <li><span className="font-medium text-foreground">Stok akhir:</span> 6 unit (10 masuk − 4 keluar)</li>
          <li><span className="font-medium text-foreground">Nilai persediaan:</span> Rp 300.000 (6 × Rp 50.000)</li>
          <li><span className="font-medium text-foreground">Laba kotor:</span> Rp 120.000 (320.000 − 200.000)</li>
          <li><span className="font-medium text-foreground">Saldo kas:</span> Rp 820.000 (1jt modal + 320rb terima − 500rb bayar)</li>
        </ul>
      </details>
    </div>
  );
}
