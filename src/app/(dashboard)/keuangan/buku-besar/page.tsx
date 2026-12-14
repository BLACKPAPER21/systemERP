/* MILIK M5 — Buku Besar per Akun (PRD §5.5)
 * Menampilkan saldo dan pergerakan per akun dari journal_lines.
 * Peran: owner | keuangan
 */
import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { accounts, journalLines, journalEntries } from "@/db/schema";
import { pageAccess } from "@/lib/auth-guard";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { PageHeader } from "@/components/shared/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRupiah, formatTanggal } from "@/lib/format";

export default async function BukuBesarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const akses = await pageAccess(["owner", "keuangan"]);
  if (!akses.ok) return <AksesDitolak pesan={akses.pesan} />;

  const sp = await searchParams;
  const kodeAkun = typeof sp.akun === "string" ? sp.akun : "";

  // Daftar semua akun
  const daftarAkun = await db
    .select()
    .from(accounts)
    .orderBy(accounts.kode);

  // Saldo per akun (agregat dari semua journal_lines)
  const saldoAkun: Record<string, { debit: number; kredit: number }> = {};
  for (const akun of daftarAkun) {
    saldoAkun[akun.id] = { debit: 0, kredit: 0 };
  }

  const semuaLines = await db
    .select({
      accountId: journalLines.accountId,
      debit: journalLines.debit,
      kredit: journalLines.kredit,
    })
    .from(journalLines);

  for (const l of semuaLines) {
    if (saldoAkun[l.accountId]) {
      saldoAkun[l.accountId].debit += Number(l.debit);
      saldoAkun[l.accountId].kredit += Number(l.kredit);
    }
  }

  // Detail pergerakan akun yang dipilih
  let detailAkun: {
    id: number;
    tanggal: string;
    nomor: string;
    keterangan: string | null;
    jurnalKeterangan: string;
    debit: string;
    kredit: string;
  }[] = [];

  const akunDipilih = kodeAkun ? daftarAkun.find((a) => a.kode === kodeAkun) : null;

  if (akunDipilih) {
    detailAkun = await db
      .select({
        id: journalEntries.id,
        tanggal: journalEntries.tanggal,
        nomor: journalEntries.nomor,
        keterangan: journalLines.keterangan,
        jurnalKeterangan: journalEntries.keterangan,
        debit: journalLines.debit,
        kredit: journalLines.kredit,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
      .where(eq(journalLines.accountId, akunDipilih.id))
      .orderBy(asc(journalEntries.tanggal), asc(journalEntries.id));
  }

  const saldoDari = (akun: (typeof daftarAkun)[number]) => {
    const s = saldoAkun[akun.id] ?? { debit: 0, kredit: 0 };
    return { ...s, saldo: akun.saldoNormal === "debit" ? s.debit - s.kredit : s.kredit - s.debit };
  };

  // Saldo berjalan untuk akun yang dipilih (mengikuti saldo normal akun).
  let berjalan = 0;
  const mutasi = detailAkun.map((l) => {
    const d = Number(l.debit);
    const k = Number(l.kredit);
    berjalan += akunDipilih?.saldoNormal === "kredit" ? k - d : d - k;
    return { ...l, saldoBerjalan: berjalan };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        judul="Buku Besar"
        deskripsi="Posisi saldo setiap akun. Pilih akun untuk melihat riwayat mutasinya."
      />

      {akunDipilih && (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/40 px-5 py-4">
            <div>
              <p className="text-xs text-muted-foreground">
                {akunDipilih.kode} · {TIPE_LABEL[akunDipilih.tipe]} · saldo normal {akunDipilih.saldoNormal}
              </p>
              <h2 className="mt-0.5 text-lg font-semibold">{akunDipilih.nama}</h2>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Saldo akhir</p>
              <Nominal nilai={saldoDari(akunDipilih).saldo} besar />
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Tanggal</TableHead>
                <TableHead>No. Jurnal</TableHead>
                <TableHead>Keterangan</TableHead>
                <TableHead className="text-right">Debit</TableHead>
                <TableHead className="text-right">Kredit</TableHead>
                <TableHead className="pr-5 text-right">Saldo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mutasi.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    Belum ada mutasi untuk akun ini.
                  </TableCell>
                </TableRow>
              )}
              {mutasi.map((l, i) => (
                <TableRow key={i}>
                  <TableCell className="pl-5 tabular-nums">{formatTanggal(l.tanggal)}</TableCell>
                  <TableCell>
                    <Link href={`/jurnal/${l.id}`} className="font-medium text-primary hover:underline">
                      {l.nomor}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-md">
                    {l.jurnalKeterangan}
                    {l.keterangan ? <span className="ml-2 text-xs text-muted-foreground">{l.keterangan}</span> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {Number(l.debit) > 0 ? formatRupiah(l.debit) : ""}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {Number(l.kredit) > 0 ? formatRupiah(l.kredit) : ""}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <Nominal nilai={l.saldoBerjalan} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="border-t px-5 py-3">
            <Link href="/keuangan/buku-besar" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Tutup detail
            </Link>
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">Akun</TableHead>
              <TableHead className="text-right">Total Debit</TableHead>
              <TableHead className="text-right">Total Kredit</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              <TableHead className="w-10 pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {URUTAN_TIPE.map((tipe) => {
              const akunTipe = daftarAkun.filter((a) => a.tipe === tipe);
              if (akunTipe.length === 0) return null;
              const subtotal = akunTipe.reduce((n, a) => n + saldoDari(a).saldo, 0);
              return [
                <TableRow key={`g-${tipe}`} className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={3} className="pl-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {TIPE_LABEL[tipe]}
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold tabular-nums text-muted-foreground">
                    {formatRupiah(subtotal)}
                  </TableCell>
                  <TableCell className="pr-5" />
                </TableRow>,
                ...akunTipe.map((akun) => {
                  const { debit, kredit, saldo } = saldoDari(akun);
                  const dipilih = kodeAkun === akun.kode;
                  const href = `/keuangan/buku-besar?akun=${akun.kode}`;
                  return (
                    <TableRow key={akun.id} className={dipilih ? "bg-primary/5" : ""}>
                      <TableCell className="pl-5">
                        <Link href={href} className="group flex items-baseline gap-2.5">
                          <span className="w-12 shrink-0 text-xs tabular-nums text-muted-foreground">{akun.kode}</span>
                          <span className="font-medium group-hover:text-primary">{akun.nama}</span>
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{formatRupiah(debit)}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{formatRupiah(kredit)}</TableCell>
                      <TableCell className="text-right">
                        <Nominal nilai={saldo} />
                      </TableCell>
                      <TableCell className="pr-5">
                        <Link href={href} aria-label={`Lihat mutasi ${akun.nama}`} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                }),
              ];
            })}
          </TableBody>
        </Table>
      </section>

      <p className="text-xs text-muted-foreground">
        Saldo bertanda kurung merah berarti berlawanan dengan saldo normal akun — biasanya ada transaksi yang
        belum tercatat lengkap. Cek mutasi akun tersebut.
      </p>
    </div>
  );
}

const URUTAN_TIPE = ["aset", "liabilitas", "ekuitas", "pendapatan", "beban"] as const;

const TIPE_LABEL: Record<string, string> = {
  aset: "Aset",
  liabilitas: "Liabilitas",
  ekuitas: "Ekuitas",
  pendapatan: "Pendapatan",
  beban: "Beban",
};

/** Saldo: netral bila wajar, abu bila nol, merah dalam kurung bila berlawanan saldo normal. */
function Nominal({ nilai, besar = false }: { nilai: number; besar?: boolean }) {
  const ukuran = besar ? "text-lg font-semibold" : "font-semibold";
  if (nilai === 0)
    return <span className={`${besar ? "text-lg" : ""} tabular-nums text-muted-foreground`}>{formatRupiah(0)}</span>;
  if (nilai < 0)
    return (
      <span className={`${ukuran} tabular-nums text-destructive`} title="Berlawanan dengan saldo normal akun">
        ({formatRupiah(Math.abs(nilai))})
      </span>
    );
  return <span className={`${ukuran} tabular-nums`}>{formatRupiah(nilai)}</span>;
}
