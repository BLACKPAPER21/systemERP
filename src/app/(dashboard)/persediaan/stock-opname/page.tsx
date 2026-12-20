
import { desc, eq, ilike } from "drizzle-orm";
import Link from "next/link";

import { db } from "@/db";
import { stockOpnames } from "@/db/schema/inventory";
import { users } from "@/db/schema/master";
import { pageAccess } from "@/lib/auth-guard";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { CheckCircle2, ChevronRight, ClipboardList, Clock, Plus, Search } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAngka, formatTanggal } from "@/lib/format";

export default async function StockOpnamePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const akses = await pageAccess(["owner", "gudang"]);

  if (!akses.ok) {
    return <AksesDitolak pesan={akses.pesan} />;
  }

  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";

  const daftarOpname = await db
    .select({
      id: stockOpnames.id,
      nomor: stockOpnames.nomor,
      tanggal: stockOpnames.tanggal,
      status: stockOpnames.status,
      namaPencatat: users.nama,
    })
    .from(stockOpnames)
    .leftJoin(users, eq(stockOpnames.dicatatOleh, users.id))
    .where(q ? ilike(stockOpnames.nomor, `%${q}%`) : undefined)
    .orderBy(desc(stockOpnames.id));

  const totalDokumen = daftarOpname.length;

  const totalDraft = daftarOpname.filter(
    (item) => item.status === "draft",
  ).length;

  const totalPosted = daftarOpname.filter(
    (item) => item.status === "posted",
  ).length;

  const KARTU = [
    { label: "Total Dokumen", nilai: totalDokumen, ikon: ClipboardList, warna: "bg-indigo-100 text-indigo-700" },
    { label: "Masih Draft", nilai: totalDraft, ikon: Clock, warna: "bg-amber-100 text-amber-700" },
    { label: "Sudah Diposting", nilai: totalPosted, ikon: CheckCircle2, warna: "bg-emerald-100 text-emerald-700" },
  ];

  return (
    <div>
      <PageHeader
        judul="Stock Opname"
        deskripsi="Hitung stok fisik di gudang, bandingkan dengan catatan sistem, lalu posting untuk menyesuaikan saldo stok."
        aksi={
          <Link
            href="/persediaan/stock-opname/baru"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
          >
            <Plus className="size-4" />
            Buat Stock Opname
          </Link>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {KARTU.map(({ label, nilai, ikon: Ikon, warna }) => (
          <Card key={label} className="py-0">
            <CardContent className="flex items-center gap-4 p-5">
              <span className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${warna}`}>
                <Ikon className="size-5" />
              </span>
              <div>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="text-2xl font-semibold">{formatAngka(nilai)}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <form method="get" className="flex gap-2 border-b p-4">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Cari nomor dokumen, mis. OPN/2026"
              className="bg-background pl-9"
            />
          </div>
          <Button type="submit" variant="outline">
            Cari
          </Button>
        </form>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Nomor Dokumen</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Dicatat Oleh</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="pr-4 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {daftarOpname.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                  {q
                    ? `Tidak ada dokumen dengan nomor "${q}".`
                    : "Belum ada dokumen Stock Opname. Klik \"Buat Stock Opname\" untuk mulai menghitung stok."}
                </TableCell>
              </TableRow>
            ) : (
              daftarOpname.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="pl-4 font-medium">
                    <Link
                      href={`/persediaan/stock-opname/${item.id}`}
                      className="text-primary hover:underline"
                    >
                      {item.nomor}
                    </Link>
                  </TableCell>
                  <TableCell>{formatTanggal(item.tanggal)}</TableCell>
                  <TableCell>{item.namaPencatat ?? "—"}</TableCell>
                  <TableCell>
                    <StatusBadge status={item.status} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <Link
                      href={`/persediaan/stock-opname/${item.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent"
                    >
                      {item.status === "draft" ? "Lanjut hitung" : "Lihat"}
                      <ChevronRight className="size-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
