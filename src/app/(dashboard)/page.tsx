/* MILIK M6 — Dashboard manajerial.
 *
 * Fitur:
 * - Filter periode (7 hari / 30 hari / 3 bulan terakhir / tahun ini) disimpan di cookie (_m6/status-dasbor.ts), bukan di URL
 * - Ekspor ringkasan dashboard (CSV siap Excel & Cetak/PDF)
 * - Baris pintasan cepat (Quick Actions) sesuai peran pengguna
 * - KPI dengan perbandingan terhadap periode sebelumnya
 * - Grafik Penjualan vs Pembelian (Recharts)
 * - Daftar dokumen yang perlu ditindaklanjuti
 * - Transaksi terakhir: 5 terbaru (tanpa paging pada "Semua jenis", dengan paging saat difilter per jenis)
 * Stok kritis dipindah ke ikon notifikasi di header (lihat NotifikasiStok).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  sql,
  sum,
} from "drizzle-orm";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Search,
} from "lucide-react";

import { db } from "@/db";
import {
  accounts,
  customers,
  goodsReceipts,
  invoices,
  journalEntries,
  journalLines,
  payments,
  products,
  purchaseOrders,
  salesOrders,
  suppliers,
} from "@/db/schema";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { IndikatorKirim } from "@/components/shared/indikator-tunda";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { pageAccess } from "@/lib/auth-guard";
import { formatAngka, formatRupiah, formatTanggal } from "@/lib/format";
import { cn } from "@/lib/utils";
import { sisaPiutangSql } from "@/services/payment";

import { aturDasbor } from "./_m6/aksi-dasbor";
import { EksporDashboard } from "./_m6/ekspor-dashboard";
import { GrafikArus, type TitikGrafik } from "./_m6/grafik-arus";
import {
  PILIHAN_PERIODE,
  daftarEmberGrafik,
  hitungRentang,
  selisihHari,
} from "./_m6/periode";
import { JENIS_TRANSAKSI, bacaStatusDasbor, type KodeJenis } from "./_m6/status-dasbor";

/* ------------------------------------------------------------------ */
/* Konstanta & tipe                                                    */
/* ------------------------------------------------------------------ */

const TRANSAKSI_PER_HALAMAN = 5;
/** Batas jumlah dokumen saat filter jenis tertentu dinyalakan. */
const BATAS_TRANSAKSI_FILTER = 100;

type TransaksiDashboard = {
  kunci: string;
  nomor: string;
  jenis: string;
  pihak: string;
  tanggal: string;
  nilai: number;
  status: string;
  href: string;
  arah: "masuk" | "keluar";
};

/* ------------------------------------------------------------------ */
/* Helper                                                              */
/* ------------------------------------------------------------------ */

function angka(nilai: string | number | null | undefined) {
  return Number(nilai ?? 0);
}

/** Escape karakter wildcard LIKE agar input pengguna dicari apa adanya. */
function polaCari(q: string) {
  return `%${q.replace(/[\\%_]/g, "\\$&")}%`;
}

async function ringkasanLaba(awal: string, akhir: string) {
  const [jual, beban] = await Promise.all([
    db
      .select({
        penjualan: sum(invoices.total),
        hpp: sum(invoices.totalHpp),
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.status, "posted"),
          gte(invoices.tanggal, awal),
          lte(invoices.tanggal, akhir),
        ),
      ),
    db
      .select({
        total: sum(sql`${journalLines.debit} - ${journalLines.kredit}`),
      })
      .from(journalLines)
      .innerJoin(
        journalEntries,
        eq(journalLines.journalEntryId, journalEntries.id),
      )
      .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
      .where(
        and(
          eq(accounts.kode, "5-200"),
          gte(journalEntries.tanggal, awal),
          lte(journalEntries.tanggal, akhir),
        ),
      ),
  ]);
  const penjualan = angka(jual[0]?.penjualan);
  const hpp = angka(jual[0]?.hpp);
  const bebanOperasional = angka(beban[0]?.total);
  return {
    penjualan,
    hpp,
    beban: bebanOperasional,
    laba: penjualan - hpp - bebanOperasional,
  };
}

/* ------------------------------------------------------------------ */
/* Komponen tampilan                                                   */
/* ------------------------------------------------------------------ */

function Perubahan({ kini, lalu }: { kini: number; lalu: number }) {
  if (lalu === 0) {
    return <>{kini === 0 ? "Belum ada pembanding" : "Baru pada periode ini"}</>;
  }
  const persen = ((kini - lalu) / Math.abs(lalu)) * 100;
  const naik = persen >= 0;
  const Ikon = naik ? ArrowUpRight : ArrowDownRight;
  return (
    <>
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium",
          naik ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400",
        )}
      >
        <Ikon className="h-3.5 w-3.5" aria-hidden="true" />
        {formatAngka(Math.round(Math.abs(persen) * 10) / 10)}%
      </span>{" "}
      vs periode lalu
    </>
  );
}

/* Satu sel pada strip KPI: label, angka utama, satu baris konteks. */
function StatKpi({
  judul,
  nilai,
  catatan,
  className,
}: {
  judul: string;
  nilai: string;
  catatan: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-1 bg-card p-4", className)}>
      <dt className="text-sm text-muted-foreground">{judul}</dt>
      <dd className="whitespace-nowrap text-[clamp(1.125rem,1.5vw,1.5rem)] font-semibold tracking-tight tabular-nums">
        {nilai}
      </dd>
      <dd className="text-xs text-muted-foreground">{catatan}</dd>
    </div>
  );
}

/* Legenda grafik yang sekaligus memuat total periode tiap seri. */
function LegendaSeri({ warna, label, nilai }: { warna: string; label: string; nilai: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="size-2.5 rounded-full" style={{ background: warna }} aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums">{nilai}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Halaman                                                             */
/* ------------------------------------------------------------------ */

export default async function DashboardPage() {
  const akses = await pageAccess(["owner", "keuangan"]);
  if (!akses.ok) return <AksesDitolak pesan={akses.pesan} />;

  const { periode, q, jenis, halaman: halamanDiminta } = await bacaStatusDasbor();
  const rentang = hitungRentang(periode);
  const pakaiPaging = jenis !== "semua";
  const batasAmbil = pakaiPaging ? BATAS_TRANSAKSI_FILTER : TRANSAKSI_PER_HALAMAN;
  const pola = q ? polaCari(q) : null;
  const hariIni = rentang.akhir;

  /** Jalankan query transaksi hanya bila jenisnya sesuai filter. */
  function jikaJenis<T>(kode: KodeJenis, query: () => PromiseLike<T[]>) {
    return jenis === "semua" || jenis === kode
      ? Promise.resolve(query())
      : Promise.resolve([] as T[]);
  }

  const [
    labaKini,
    labaLalu,
    ringkasanPersediaan,
    grafikPenjualan,
    grafikPembelian,
    piutangTerbuka,
    hutangTerbuka,
    statusSo,
    statusPo,
    statusInvoice,
    statusGrn,
    invoiceTerbaru,
    pembayaranTerbaru,
    jurnalTerbaru,
    penerimaanTerbaru,
    pesananPenjualanTerbaru,
    pesananPembelianTerbaru,
  ] = await Promise.all([
    ringkasanLaba(rentang.awal, rentang.akhir),
    ringkasanLaba(rentang.awalLalu, rentang.akhirLalu),
    db
      .select({
        jumlah: count(),
        totalNilai: sum(
          sql`${products.stokSaatIni} * ${products.hargaPokokRataRata}`,
        ),
      })
      .from(products),
    db
      .select({ tanggal: invoices.tanggal, total: sum(invoices.total) })
      .from(invoices)
      .where(
        and(
          eq(invoices.status, "posted"),
          gte(invoices.tanggal, rentang.awal),
          lte(invoices.tanggal, rentang.akhir),
        ),
      )
      .groupBy(invoices.tanggal),
    db
      .select({ tanggal: goodsReceipts.tanggal, total: sum(goodsReceipts.total) })
      .from(goodsReceipts)
      .where(
        and(
          eq(goodsReceipts.status, "posted"),
          gte(goodsReceipts.tanggal, rentang.awal),
          lte(goodsReceipts.tanggal, rentang.akhir),
        ),
      )
      .groupBy(goodsReceipts.tanggal),
    db
      .select({ jatuhTempo: invoices.jatuhTempo, total: sisaPiutangSql }) // sisa setelah DP/cicilan
      .from(invoices)
      .where(
        and(eq(invoices.status, "posted"), eq(invoices.statusBayar, "belum")),
      ),
    db
      .select({ tanggal: goodsReceipts.tanggal, total: goodsReceipts.total })
      .from(goodsReceipts)
      .where(
        and(
          eq(goodsReceipts.status, "posted"),
          eq(goodsReceipts.statusBayar, "belum"),
        ),
      ),
    db
      .select({ status: salesOrders.status, jumlah: count() })
      .from(salesOrders)
      .groupBy(salesOrders.status),
    db
      .select({ status: purchaseOrders.status, jumlah: count() })
      .from(purchaseOrders)
      .groupBy(purchaseOrders.status),
    db
      .select({ status: invoices.status, jumlah: count() })
      .from(invoices)
      .groupBy(invoices.status),
    db
      .select({ status: goodsReceipts.status, jumlah: count() })
      .from(goodsReceipts)
      .groupBy(goodsReceipts.status),

    // ---- Transaksi terakhir (dibatasi periode, pencarian & jenis) ----
    jikaJenis("invoice", () =>
      db
        .select({
          nomor: invoices.nomor,
          tanggal: invoices.tanggal,
          total: invoices.total,
          status: invoices.status,
          pihak: customers.nama,
        })
        .from(invoices)
        .innerJoin(salesOrders, eq(invoices.soId, salesOrders.id))
        .innerJoin(customers, eq(salesOrders.customerId, customers.id))
        .where(
          and(
            gte(invoices.tanggal, rentang.awal),
            lte(invoices.tanggal, rentang.akhir),
            pola
              ? or(ilike(invoices.nomor, pola), ilike(customers.nama, pola))
              : undefined,
          ),
        )
        .orderBy(desc(invoices.tanggal), desc(invoices.id))
        .limit(batasAmbil),
    ),
    jikaJenis("pembayaran", () =>
      db
        .select({
          nomor: payments.nomor,
          tanggal: payments.tanggal,
          jumlah: payments.jumlah,
          tipe: payments.tipe,
          refType: payments.refType,
          refId: payments.refId,
        })
        .from(payments)
        .where(
          and(
            gte(payments.tanggal, rentang.awal),
            lte(payments.tanggal, rentang.akhir),
            pola ? ilike(payments.nomor, pola) : undefined,
          ),
        )
        .orderBy(desc(payments.tanggal), desc(payments.id))
        .limit(batasAmbil),
    ),
    jikaJenis("jurnal", () =>
      db
        .select({
          id: journalEntries.id,
          nomor: journalEntries.nomor,
          tanggal: journalEntries.tanggal,
          total: journalEntries.totalDebit,
          keterangan: journalEntries.keterangan,
          refType: journalEntries.refType,
          refId: journalEntries.refId,
        })
        .from(journalEntries)
        .where(
          and(
            gte(journalEntries.tanggal, rentang.awal),
            lte(journalEntries.tanggal, rentang.akhir),
            pola
              ? or(
                  ilike(journalEntries.nomor, pola),
                  ilike(journalEntries.keterangan, pola),
                )
              : undefined,
          ),
        )
        .orderBy(desc(journalEntries.tanggal), desc(journalEntries.id))
        .limit(batasAmbil),
    ),
    jikaJenis("penerimaan", () =>
      db
        .select({
          nomor: goodsReceipts.nomor,
          tanggal: goodsReceipts.tanggal,
          total: goodsReceipts.total,
          status: goodsReceipts.status,
          pihak: suppliers.nama,
        })
        .from(goodsReceipts)
        .innerJoin(purchaseOrders, eq(goodsReceipts.poId, purchaseOrders.id))
        .innerJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
        .where(
          and(
            gte(goodsReceipts.tanggal, rentang.awal),
            lte(goodsReceipts.tanggal, rentang.akhir),
            pola
              ? or(ilike(goodsReceipts.nomor, pola), ilike(suppliers.nama, pola))
              : undefined,
          ),
        )
        .orderBy(desc(goodsReceipts.tanggal), desc(goodsReceipts.id))
        .limit(batasAmbil),
    ),
    jikaJenis("so", () =>
      db
        .select({
          nomor: salesOrders.nomor,
          tanggal: salesOrders.tanggal,
          total: salesOrders.total,
          status: salesOrders.status,
          pihak: customers.nama,
        })
        .from(salesOrders)
        .innerJoin(customers, eq(salesOrders.customerId, customers.id))
        .where(
          and(
            gte(salesOrders.tanggal, rentang.awal),
            lte(salesOrders.tanggal, rentang.akhir),
            pola
              ? or(ilike(salesOrders.nomor, pola), ilike(customers.nama, pola))
              : undefined,
          ),
        )
        .orderBy(desc(salesOrders.tanggal), desc(salesOrders.id))
        .limit(batasAmbil),
    ),
    jikaJenis("po", () =>
      db
        .select({
          nomor: purchaseOrders.nomor,
          tanggal: purchaseOrders.tanggal,
          total: purchaseOrders.total,
          status: purchaseOrders.status,
          pihak: suppliers.nama,
        })
        .from(purchaseOrders)
        .innerJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
        .where(
          and(
            gte(purchaseOrders.tanggal, rentang.awal),
            lte(purchaseOrders.tanggal, rentang.akhir),
            pola
              ? or(ilike(purchaseOrders.nomor, pola), ilike(suppliers.nama, pola))
              : undefined,
          ),
        )
        .orderBy(desc(purchaseOrders.tanggal), desc(purchaseOrders.id))
        .limit(batasAmbil),
    ),
  ]);

  /* ---- Grafik ---- */
  const kunciEmber = (tanggal: string) =>
    rentang.kelompok === "bulan" ? tanggal.slice(0, 7) : tanggal;
  const petaGrafik = new Map<string, TitikGrafik>(
    daftarEmberGrafik(rentang).map((e) => [
      e.kunci,
      { label: e.label, penjualan: 0, pembelian: 0 },
    ]),
  );
  for (const baris of grafikPenjualan) {
    const titik = petaGrafik.get(kunciEmber(baris.tanggal));
    if (titik) titik.penjualan += angka(baris.total);
  }
  for (const baris of grafikPembelian) {
    const titik = petaGrafik.get(kunciEmber(baris.tanggal));
    if (titik) titik.pembelian += angka(baris.total);
  }
  const dataGrafik = [...petaGrafik.values()];
  const totalPembelianPeriode = dataGrafik.reduce((t, d) => t + d.pembelian, 0);

  /* ---- Piutang & hutang (untuk KPI dan "Perlu Tindakan") ---- */
  const totalPiutang = piutangTerbuka.reduce((t, inv) => t + angka(inv.total), 0);
  const totalHutang = hutangTerbuka.reduce((t, grn) => t + angka(grn.total), 0);
  const invoiceJatuhTempo = piutangTerbuka.filter(
    (inv) => selisihHari(hariIni, inv.jatuhTempo) > 0,
  ).length;

  /* ---- Perlu tindakan ---- */
  const hitung = (baris: { status: string; jumlah: number }[], status: string) =>
    baris.find((b) => b.status === status)?.jumlah ?? 0;
  const perluTindakan = [
    {
      label: "Invoice lewat jatuh tempo",
      jumlah: invoiceJatuhTempo,
      href: "/keuangan/pembayaran",
      penting: true,
    },
    {
      label: "Pesanan penjualan menunggu konfirmasi",
      jumlah: hitung(statusSo, "draft"),
      href: "/penjualan/so",
      penting: false,
    },
    {
      label: "Pesanan penjualan siap dibuatkan invoice",
      jumlah: hitung(statusSo, "confirmed"),
      href: "/penjualan/so",
      penting: false,
    },
    {
      label: "Invoice belum diposting",
      jumlah: hitung(statusInvoice, "draft"),
      href: "/penjualan/so/invoice",
      penting: false,
    },
    {
      label: "Pesanan pembelian menunggu persetujuan",
      jumlah: hitung(statusPo, "draft"),
      href: "/pembelian/po",
      penting: false,
    },
    {
      label: "Pesanan pembelian menunggu barang datang",
      jumlah: hitung(statusPo, "approved"),
      href: "/pembelian/po",
      penting: false,
    },
    {
      label: "Penerimaan barang belum diposting",
      jumlah: hitung(statusGrn, "draft"),
      href: "/pembelian/grn",
      penting: false,
    },
  ].filter((t) => t.jumlah > 0);

  /* ---- Transaksi terakhir ---- */
  const semuaTransaksi: TransaksiDashboard[] = [
    ...invoiceTerbaru.map((item) => ({
      kunci: `inv-${item.nomor}`,
      nomor: item.nomor,
      jenis: "Invoice penjualan",
      pihak: item.pihak,
      tanggal: item.tanggal,
      nilai: angka(item.total),
      status: item.status,
      href: "/penjualan/so/invoice",
      arah: "masuk" as const,
    })),
    ...pembayaranTerbaru.map((item) => ({
      kunci: `pay-${item.nomor}`,
      nomor: item.nomor,
      jenis: item.tipe === "in" ? "Pembayaran pelanggan" : "Pembayaran supplier",
      pihak: `${item.refType === "invoice" ? "Invoice" : "Penerimaan"} #${item.refId}`,
      tanggal: item.tanggal,
      nilai: angka(item.jumlah),
      status: "posted",
      href: "/keuangan/pembayaran",
      arah: item.tipe === "in" ? ("masuk" as const) : ("keluar" as const),
    })),
    ...jurnalTerbaru.map((item) => ({
      kunci: `jur-${item.id}`,
      nomor: item.nomor,
      jenis: "Jurnal",
      pihak: item.refId
        ? `${item.keterangan} · Sumber #${item.refId}`
        : item.keterangan,
      tanggal: item.tanggal,
      nilai: angka(item.total),
      status: "posted",
      href: `/jurnal/${item.id}`,
      arah:
        item.refType === "invoice_hpp" ? ("keluar" as const) : ("masuk" as const),
    })),
    ...penerimaanTerbaru.map((item) => ({
      kunci: `grn-${item.nomor}`,
      nomor: item.nomor,
      jenis: "Penerimaan barang",
      pihak: item.pihak,
      tanggal: item.tanggal,
      nilai: angka(item.total),
      status: item.status,
      href: "/pembelian/grn",
      arah: "masuk" as const,
    })),
    ...pesananPenjualanTerbaru.map((item) => ({
      kunci: `so-${item.nomor}`,
      nomor: item.nomor,
      jenis: "Pesanan penjualan",
      pihak: item.pihak,
      tanggal: item.tanggal,
      nilai: angka(item.total),
      status: item.status,
      href: "/penjualan/so",
      arah: "masuk" as const,
    })),
    ...pesananPembelianTerbaru.map((item) => ({
      kunci: `po-${item.nomor}`,
      nomor: item.nomor,
      jenis: "Pesanan pembelian",
      pihak: item.pihak,
      tanggal: item.tanggal,
      nilai: angka(item.total),
      status: item.status,
      href: "/pembelian/po",
      arah: "keluar" as const,
    })),
  ]
    .sort(
      (a, b) =>
        b.tanggal.localeCompare(a.tanggal) || b.nomor.localeCompare(a.nomor),
    )
    .slice(0, batasAmbil);

  const totalHalamanTransaksi = Math.max(
    1,
    Math.ceil(semuaTransaksi.length / TRANSAKSI_PER_HALAMAN),
  );
  const halamanTransaksi = pakaiPaging
    ? Math.min(halamanDiminta, totalHalamanTransaksi)
    : 1;
  const transaksiDitampilkan = pakaiPaging
    ? semuaTransaksi.slice(
        (halamanTransaksi - 1) * TRANSAKSI_PER_HALAMAN,
        halamanTransaksi * TRANSAKSI_PER_HALAMAN,
      )
    : semuaTransaksi;
  const adaFilterTransaksi = q !== "" || jenis !== "semua";

  const totalNilaiPersediaan = angka(ringkasanPersediaan[0]?.totalNilai);
  const labelJenisAktif =
    JENIS_TRANSAKSI.find((j) => j.kode === jenis)?.label ?? "Semua jenis";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        judul={`Selamat datang, ${akses.sesi.nama}`}
        deskripsi={`Ringkasan usaha · ${formatTanggal(rentang.awal)} – ${formatTanggal(rentang.akhir)}`}
        aksi={
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <form
              action={aturDasbor}
              aria-label="Pilih periode"
              className="inline-flex rounded-lg border bg-background p-0.5"
            >
              {PILIHAN_PERIODE.map((p) => {
                const aktif = p.kode === periode;
                return (
                  <button
                    key={p.kode}
                    type="submit"
                    name="periode"
                    value={p.kode}
                    aria-pressed={aktif}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium transition-colors has-data-tunda:bg-primary/15 has-data-tunda:text-foreground",
                      aktif
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    {p.label}
                    <IndikatorKirim nama="periode" nilai={p.kode} />
                  </button>
                );
              })}
            </form>
            <EksporDashboard
              data={{
                kodePeriode: periode,
                labelPeriode: rentang.label,
                awal: rentang.awal,
                akhir: rentang.akhir,
                dicetakOleh: akses.sesi.nama,
                peran: akses.sesi.peran,
                filterCari: q,
                filterJenisLabel: labelJenisAktif,
                kpi: {
                  penjualanKini: labaKini.penjualan,
                  penjualanLalu: labaLalu.penjualan,
                  hppKini: labaKini.hpp,
                  bebanKini: labaKini.beban,
                  labaKini: labaKini.laba,
                  labaLalu: labaLalu.laba,
                  totalPembelian: totalPembelianPeriode,
                  totalPiutang,
                  jumlahPiutang: piutangTerbuka.length,
                  invoiceJatuhTempo,
                  totalHutang,
                  jumlahHutang: hutangTerbuka.length,
                  nilaiPersediaan: totalNilaiPersediaan,
                  jumlahProduk: ringkasanPersediaan[0]?.jumlah ?? 0,
                },
                grafik: dataGrafik,
                perluTindakan: perluTindakan.map((t) => ({
                  label: t.label,
                  jumlah: t.jumlah,
                })),
                transaksi: semuaTransaksi.map((t) => ({
                  nomor: t.nomor,
                  jenis: t.jenis,
                  pihak: t.pihak,
                  tanggal: t.tanggal,
                  nilai: t.nilai,
                  status: t.status,
                  arah: t.arah,
                })),
              }}
            />
          </div>
        }
      />

      {/* ---- KPI: satu strip, garis pemisah 1px dari celah grid ---- */}
      <section aria-label="Indikator kinerja utama">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border xl:grid-cols-5">
          <StatKpi
            judul={`Penjualan · ${rentang.label}`}
            nilai={formatRupiah(labaKini.penjualan)}
            catatan={<Perubahan kini={labaKini.penjualan} lalu={labaLalu.penjualan} />}
          />
          <StatKpi
            judul={`Laba bersih · ${rentang.label}`}
            nilai={formatRupiah(labaKini.laba)}
            catatan={<Perubahan kini={labaKini.laba} lalu={labaLalu.laba} />}
          />
          <StatKpi
            judul="Piutang"
            nilai={formatRupiah(totalPiutang)}
            catatan={
              <>
                {formatAngka(piutangTerbuka.length)} invoice
                {invoiceJatuhTempo > 0 ? (
                  <span className="font-medium text-rose-700 dark:text-rose-400">
                    {" "}· {formatAngka(invoiceJatuhTempo)} lewat tempo
                  </span>
                ) : null}
              </>
            }
          />
          <StatKpi
            judul="Hutang"
            nilai={formatRupiah(totalHutang)}
            catatan={`${formatAngka(hutangTerbuka.length)} penerimaan belum dibayar`}
          />
          <StatKpi
            className="col-span-2 xl:col-span-1"
            judul="Nilai persediaan"
            nilai={formatRupiah(totalNilaiPersediaan)}
            catatan={`${formatAngka(ringkasanPersediaan[0]?.jumlah ?? 0)} produk · harga pokok rata-rata`}
          />
        </dl>
      </section>

      {/* ---- Grafik + Perlu tindakan ---- */}
      <section className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <CardTitle className="text-base">Penjualan vs pembelian</CardTitle>
              <CardDescription className="mt-1">
                {rentang.kelompok === "bulan" ? "Per bulan" : "Per hari"} ·{" "}
                {rentang.label.toLowerCase()}
              </CardDescription>
            </div>
            <dl className="flex gap-6">
              <LegendaSeri
                warna="var(--chart-1)"
                label="Penjualan"
                nilai={formatRupiah(labaKini.penjualan)}
              />
              <LegendaSeri
                warna="var(--chart-2)"
                label="Pembelian"
                nilai={formatRupiah(totalPembelianPeriode)}
              />
            </dl>
          </CardHeader>
          <CardContent>
            <GrafikArus data={dataGrafik} />
          </CardContent>
        </Card>

        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="text-base">Perlu tindakan</CardTitle>
            <CardDescription>Dokumen yang menunggu diproses</CardDescription>
          </CardHeader>
          <CardContent className={perluTindakan.length === 0 ? undefined : "px-0 -mb-4"}>
            {perluTindakan.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CircleCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Semua dokumen sudah diproses.
              </p>
            ) : (
              <ul className="divide-y border-t">
                {perluTindakan.map((t) => (
                  <li key={t.label}>
                    <Link
                      href={t.href}
                      className="flex items-center gap-3 px-4 py-3 text-sm transition-colors last:rounded-b-xl hover:bg-accent/60"
                    >
                      <span
                        className={cn(
                          "w-6 shrink-0 text-right font-semibold tabular-nums",
                          t.penting && "text-rose-700 dark:text-rose-400",
                        )}
                      >
                        {formatAngka(t.jumlah)}
                      </span>
                      <span className="flex-1">{t.label}</span>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {/* ---- Transaksi terakhir ---- */}
      <Card className="gap-0 pb-0">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <CardTitle className="text-base">Transaksi terakhir</CardTitle>
            <CardDescription className="mt-1">
              {pakaiPaging
                ? `${labelJenisAktif} · ${rentang.label.toLowerCase()}`
                : `${TRANSAKSI_PER_HALAMAN} dokumen terbaru · ${rentang.label.toLowerCase()}`}
            </CardDescription>
          </div>
          <form
            key={`${periode}|${q}|${jenis}`}
            action={aturDasbor}
            role="search"
            aria-label="Cari transaksi"
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative">
              <label htmlFor="cari-transaksi" className="sr-only">
                Cari nomor dokumen atau nama pihak
              </label>
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="cari-transaksi"
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Cari dokumen atau pihak…"
                maxLength={100}
                className="h-8 w-56 pl-8 text-sm"
              />
            </div>
            <label htmlFor="jenis-transaksi" className="sr-only">
              Jenis transaksi
            </label>
            <select
              id="jenis-transaksi"
              name="jenis"
              defaultValue={jenis}
              className="h-8 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {JENIS_TRANSAKSI.map((j) => (
                <option key={j.kode} value={j.kode}>
                  {j.label}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Cari
              {/* menyala hanya bila yang dikirim bukan tombol Reset */}
              <IndikatorKirim nama="reset" nilai={null} />
            </button>
            {adaFilterTransaksi ? (
              <button
                type="submit"
                name="reset"
                value="1"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Reset
                <IndikatorKirim nama="reset" nilai="1" />
              </button>
            ) : null}
          </form>
        </CardHeader>

        <Table className="min-w-160">
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="pl-4">Dokumen</TableHead>
              <TableHead>Keterangan</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead className="text-right">Nilai</TableHead>
              <TableHead className="pr-4">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transaksiDitampilkan.map((transaksi) => (
              <TableRow key={transaksi.kunci}>
                <TableCell className="pl-4">
                  <Link
                    href={transaksi.href}
                    className="font-medium text-primary hover:underline"
                  >
                    {transaksi.nomor}
                  </Link>
                </TableCell>
                <TableCell>
                  <p>{transaksi.jenis}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {transaksi.pihak}
                  </p>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {formatTanggal(transaksi.tanggal)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatRupiah(transaksi.nilai)}
                </TableCell>
                <TableCell className="pr-4">
                  <StatusBadge status={transaksi.status} />
                </TableCell>
              </TableRow>
            ))}
            {semuaTransaksi.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-8 text-center text-muted-foreground"
                >
                  {adaFilterTransaksi
                    ? "Tidak ada transaksi yang cocok dengan pencarian/filter."
                    : "Belum ada transaksi pada periode ini."}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        {pakaiPaging ? (
          <div className="px-4 py-4">
            <PaginasiDasbor
              halaman={halamanTransaksi}
              totalHalaman={totalHalamanTransaksi}
              total={semuaTransaksi.length}
            />
          </div>
        ) : null}
      </Card>
    </div>
  );
}

/** Paginasi transaksi dashboard: tombol form, halaman disimpan di cookie. */
function PaginasiDasbor({
  halaman,
  totalHalaman,
  total,
}: {
  halaman: number;
  totalHalaman: number;
  total: number;
}) {
  const kelas =
    "inline-flex h-8 items-center rounded-md border bg-background px-2.5 text-muted-foreground hover:bg-accent disabled:pointer-events-none disabled:opacity-40 has-data-tunda:bg-accent";
  return (
    <form action={aturDasbor} className="flex items-center justify-between text-sm">
      <p className="text-muted-foreground">
        {total === 0 ? "Tidak ada data." : `Halaman ${halaman} dari ${totalHalaman} — ${total} data`}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          name="halaman"
          value={halaman - 1}
          disabled={halaman <= 1}
          aria-label="Halaman sebelumnya"
          className={kelas}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          <IndikatorKirim nama="halaman" nilai={String(halaman - 1)} />
        </button>
        <button
          type="submit"
          name="halaman"
          value={halaman + 1}
          disabled={halaman >= totalHalaman}
          aria-label="Halaman berikutnya"
          className={kelas}
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
          <IndikatorKirim nama="halaman" nilai={String(halaman + 1)} />
        </button>
      </div>
    </form>
  );
}
