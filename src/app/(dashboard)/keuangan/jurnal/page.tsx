/* MILIK M5 — Halaman Daftar Jurnal Umum (PRD §5.5)
 * Peran: owner | keuangan
 * Menampilkan semua journal_entries dengan detail baris debit/kredit.
 */
import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, SQL } from "drizzle-orm";

import Link from "next/link";
import { BookOpen, CheckCircle2, ChevronRight, Info, Search } from "lucide-react";

import { db } from "@/db";
import { journalEntries, journalLines, accounts, users } from "@/db/schema";
import { pageAccess } from "@/lib/auth-guard";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { StatusBadge } from "@/components/ui/status-badge";

const PER_HALAMAN = 15;

export default async function JurnalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const akses = await pageAccess(["owner", "keuangan"]);
  if (!akses.ok) return <AksesDitolak pesan={akses.pesan} />;

  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const tglDari = typeof sp.dari === "string" ? sp.dari : "";
  const tglSampai = typeof sp.sampai === "string" ? sp.sampai : "";
  const halaman = Math.max(1, Number(sp.halaman ?? 1) || 1);

  const filters: SQL[] = [];
  if (q) {
    filters.push(
      or(
        ilike(journalEntries.nomor, `%${q}%`),
        ilike(journalEntries.keterangan, `%${q}%`),
      )!,
    );
  }
  if (tglDari) filters.push(gte(journalEntries.tanggal, tglDari));
  if (tglSampai) filters.push(lte(journalEntries.tanggal, tglSampai));

  const where = filters.length > 0 ? and(...filters) : undefined;

  const [{ total }] = await db
    .select({ total: count() })
    .from(journalEntries)
    .where(where);

  const rows = await db
    .select({
      id: journalEntries.id,
      nomor: journalEntries.nomor,
      tanggal: journalEntries.tanggal,
      keterangan: journalEntries.keterangan,
      refType: journalEntries.refType,
      totalDebit: journalEntries.totalDebit,
      totalKredit: journalEntries.totalKredit,
      dibuatOlehNama: users.nama,
    })
    .from(journalEntries)
    .leftJoin(users, eq(journalEntries.dibuatOleh, users.id))
    .where(where)
    .orderBy(desc(journalEntries.id))
    .limit(PER_HALAMAN)
    .offset((halaman - 1) * PER_HALAMAN);

  // Ambil baris jurnal untuk setiap entry yang ditampilkan
  const entryIds = rows.map((r) => r.id);
  const allLines =
    entryIds.length > 0
      ? await db
          .select({
            journalEntryId: journalLines.journalEntryId,
            debit: journalLines.debit,
            kredit: journalLines.kredit,
            keterangan: journalLines.keterangan,
            namaAkun: accounts.nama,
            kodeAkun: accounts.kode,
          })
          .from(journalLines)
          .leftJoin(accounts, eq(journalLines.accountId, accounts.id))
          .where(inArray(journalLines.journalEntryId, entryIds))
          .orderBy(asc(journalLines.id))
      : [];

  // Group lines per entry
  const linesPerEntry = new Map<number, typeof allLines>();
  for (const id of entryIds) {
    linesPerEntry.set(id, []);
  }

  for (const line of allLines) {
    const arr = linesPerEntry.get(line.journalEntryId) ?? [];
    arr.push(line);
    linesPerEntry.set(line.journalEntryId, arr);
  }

  const filters2 = { q, dari: tglDari, sampai: tglSampai };
  const adaFilter = Boolean(q || tglDari || tglSampai);
  const kelasInput =
    "h-10 rounded-lg border border-input bg-background px-3 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring/40";

  return (
    <div className="space-y-6">
      <PageHeader
        judul="Jurnal Umum"
        deskripsi="Catatan debit dan kredit yang terbentuk otomatis setiap ada transaksi."
      />

      <div className="flex gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <p className="text-foreground/80">
          Jurnal <b>tidak diisi atau diubah di sini</b>. Jurnal dibuat otomatis saat invoice terbit,
          barang diterima, pembayaran atau beban dicatat. Untuk koreksi, ubah atau batalkan dokumen
          sumbernya. Klik nomor jurnal untuk melihat dokumen asalnya.
        </p>
      </div>

      <form method="GET" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-sm">
        <label className="flex min-w-56 flex-1 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Cari nomor / keterangan</span>
          <span className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input name="q" defaultValue={q} placeholder="mis. INV/2026 atau Warung" className={`${kelasInput} w-full pl-9`} />
          </span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Dari tanggal</span>
          <input name="dari" type="date" defaultValue={tglDari} className={kelasInput} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Sampai tanggal</span>
          <input name="sampai" type="date" defaultValue={tglSampai} className={kelasInput} />
        </label>
        <button type="submit" className="h-10 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90">
          Terapkan
        </button>
        {adaFilter && (
          <Link href="/keuangan/jurnal" className="inline-flex h-10 items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted">
            Hapus filter
          </Link>
        )}
      </form>

      <p className="text-sm text-muted-foreground">
        {total} jurnal{adaFilter ? " sesuai filter" : ""}
      </p>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center">
          <BookOpen className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" aria-hidden />
          <p className="font-medium">{adaFilter ? "Tidak ada jurnal yang cocok" : "Belum ada jurnal"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {adaFilter ? "Coba ubah kata kunci atau rentang tanggal." : "Jurnal akan muncul setelah ada transaksi."}
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const entryLines = linesPerEntry.get(r.id) ?? [];
            const seimbang = Number(r.totalDebit) === Number(r.totalKredit);
            return (
              <li key={r.id} className="overflow-hidden rounded-xl border bg-card shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/40 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/jurnal/${r.id}`} className="font-semibold text-primary hover:underline">
                        {r.nomor}
                      </Link>
                      <StatusBadge status={r.refType} />
                    </div>
                    <p className="mt-1 text-sm">{r.keterangan}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatTanggal(r.tanggal)} · oleh {r.dibuatOlehNama ?? "sistem"}
                    </p>
                  </div>
                  <Link
                    href={`/jurnal/${r.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    Lihat sumber <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-5">Akun</TableHead>
                      <TableHead className="w-40 text-right">Debit</TableHead>
                      <TableHead className="w-40 pr-5 text-right">Kredit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entryLines.map((l, i) => {
                      const kredit = Number(l.kredit) > 0;
                      return (
                        <TableRow key={i}>
                          {/* Konvensi akuntansi: baris kredit menjorok ke kanan */}
                          <TableCell className={kredit ? "pl-12" : "pl-5"}>
                            <span className="mr-2 text-xs tabular-nums text-muted-foreground">{l.kodeAkun}</span>
                            <span className="font-medium">{l.namaAkun}</span>
                            {l.keterangan ? <span className="ml-2 text-xs text-muted-foreground">{l.keterangan}</span> : null}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {Number(l.debit) > 0 ? formatRupiah(l.debit) : ""}
                          </TableCell>
                          <TableCell className="pr-5 text-right tabular-nums">
                            {kredit ? formatRupiah(l.kredit) : ""}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    <TableRow className="border-t-2 bg-muted/20 font-semibold hover:bg-muted/20">
                      <TableCell className="pl-5 text-xs font-medium text-muted-foreground">
                        {seimbang ? (
                          <span className="inline-flex items-center gap-1 text-green-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Seimbang
                          </span>
                        ) : (
                          <span className="text-destructive">Tidak seimbang</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatRupiah(r.totalDebit)}</TableCell>
                      <TableCell className="pr-5 text-right tabular-nums">{formatRupiah(r.totalKredit)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        basePath="/keuangan/jurnal"
        halaman={halaman}
        perHalaman={PER_HALAMAN}
        total={total}
        filters={filters2}
      />
    </div>
  );
}
