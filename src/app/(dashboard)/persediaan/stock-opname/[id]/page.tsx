
import { CatatStokFisikForm } from "./catat-stok-fisik-form";
import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostingStockOpnameButton } from "./posting-stock-opname-button";
import { db } from "@/db";
import { products, users } from "@/db/schema/master";
import {
  stockOpnames,
  stockOpnameItems,
} from "@/db/schema/inventory";
import { pageAccess } from "@/lib/auth-guard";
import { AksesDitolak } from "@/components/shared/akses-ditolak";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { ArrowLeft, CheckCircle2, Info } from "lucide-react";
import { HapusItemButton } from "./hapus-item-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAngka, formatTanggal } from "@/lib/format";

export default async function DetailStockOpnamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const akses = await pageAccess(["owner", "gudang"]);

  if (!akses.ok) {
    return <AksesDitolak pesan={akses.pesan} />;
  }

  const { id } = await params;
  const opnameId = Number(id);

  if (!Number.isInteger(opnameId) || opnameId <= 0) {
    notFound();
  }

  const [opname] = await db
    .select({
      nomor: stockOpnames.nomor,
      tanggal: stockOpnames.tanggal,
      status: stockOpnames.status,
      namaPencatat: users.nama,
    })
    .from(stockOpnames)
    .leftJoin(users, eq(stockOpnames.dicatatOleh, users.id))
    .where(eq(stockOpnames.id, opnameId))
    .limit(1);

  if (!opname) {
    notFound();
  }

  const daftarItem = await db
    .select({
      id: stockOpnameItems.id,
      productId: stockOpnameItems.productId,
      sku: products.sku,
      namaProduk: products.nama,
      satuan: products.satuan,
      qtySistem: stockOpnameItems.qtySistem,
      qtyFisik: stockOpnameItems.qtyFisik,
      selisih: stockOpnameItems.selisih,
    })
    .from(stockOpnameItems)
    .innerJoin(
      products,
      eq(stockOpnameItems.productId, products.id),
    )
    .where(eq(stockOpnameItems.opnameId, opnameId))
    .orderBy(asc(products.sku));
      const semuaProduk = await db
    .select({
      id: products.id,
      sku: products.sku,
      nama: products.nama,
      satuan: products.satuan,
      stokSaatIni: products.stokSaatIni,
    })
    .from(products)
    .where(eq(products.aktif, true))
    .orderBy(asc(products.sku));

  const produkSudahDicatat = new Set(
    daftarItem.map((item) => item.productId),
  );

  const produkTersedia = semuaProduk
    .filter((produk) => !produkSudahDicatat.has(produk.id))
    .map((produk) => ({
      ...produk,
      stokSaatIni: String(produk.stokSaatIni),
    }));

  const selisihNum = daftarItem.map((item) => Number(item.selisih));
  const jumlahLebih = selisihNum.filter((n) => n > 0).length;
  const jumlahKurang = selisihNum.filter((n) => n < 0).length;
  const jumlahCocok = selisihNum.filter((n) => n === 0).length;
  const draft = opname.status === "draft";
  const totalProduk = produkTersedia.length + daftarItem.length;

  return (
    <div>
      <Link
        href="/persediaan/stock-opname"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Daftar Stock Opname
      </Link>

      <PageHeader
        judul={opname.nomor}
        deskripsi={`Stock opname tanggal ${formatTanggal(opname.tanggal)} · dicatat oleh ${opname.namaPencatat ?? "—"}`}
        aksi={<StatusBadge status={opname.status} className="px-3 py-1 text-sm" />}
      />

      {draft ? (
        <div className="mb-6 flex gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Hitung barang di gudang, lalu catat jumlahnya satu per satu. Stok di sistem{" "}
            <span className="font-semibold">belum berubah</span> sampai dokumen ini diposting. Salah
            input? Hapus barisnya lalu catat ulang.
          </p>
        </div>
      ) : (
        <div className="mb-6 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <p>Dokumen sudah diposting. Saldo stok sudah disesuaikan dengan hasil hitung fisik.</p>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Ringkas label="Produk dihitung" nilai={`${daftarItem.length} / ${totalProduk}`} />
        <Ringkas label="Cocok" nilai={jumlahCocok} warna="text-foreground" />
        <Ringkas label="Lebih dari sistem" nilai={jumlahLebih} warna="text-emerald-600" />
        <Ringkas label="Kurang dari sistem" nilai={jumlahKurang} warna="text-red-600" />
      </div>

      <div className={draft ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" : ""}>
        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b px-5 py-4">
            <h2 className="font-semibold">Hasil Penghitungan</h2>
            <p className="text-sm text-muted-foreground">
              Selisih = stok fisik − stok sistem saat dihitung.
            </p>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Produk</TableHead>
                  <TableHead className="text-right">Stok Sistem</TableHead>
                  <TableHead className="text-right">Stok Fisik</TableHead>
                  <TableHead className="text-right">Selisih</TableHead>
                  {draft ? <TableHead className="w-12 pr-5" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {daftarItem.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={draft ? 5 : 4} className="py-12 text-center text-muted-foreground">
                      {draft
                        ? "Belum ada produk yang dihitung. Mulai dari form di samping."
                        : "Dokumen ini tidak berisi produk."}
                    </TableCell>
                  </TableRow>
                ) : (
                  daftarItem.map((item) => {
                    const n = Number(item.selisih);
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="pl-5">
                          <p className="font-medium">{item.namaProduk}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.sku} · {item.satuan}
                          </p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatAngka(item.qtySistem)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatAngka(item.qtyFisik)}</TableCell>
                        <TableCell className="text-right">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums ${
                              n > 0
                                ? "bg-emerald-100 text-emerald-700"
                                : n < 0
                                  ? "bg-red-100 text-red-700"
                                  : "text-muted-foreground"
                            }`}
                          >
                            {n > 0 ? "+" : ""}
                            {n === 0 ? "Cocok" : formatAngka(item.selisih)}
                          </span>
                        </TableCell>
                        {draft ? (
                          <TableCell className="pr-5 text-right">
                            <HapusItemButton itemId={item.id} nama={item.namaProduk} />
                          </TableCell>
                        ) : null}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </section>

        {draft ? (
          <aside className="space-y-6 lg:sticky lg:top-6">
            <CatatStokFisikForm opnameId={opnameId} daftarProduk={produkTersedia} />
            <section className="rounded-xl border bg-card p-5">
              <h2 className="font-semibold">Selesai menghitung?</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Posting akan menyesuaikan saldo stok sesuai hasil hitung. Setelah diposting, dokumen
                tidak bisa diubah lagi.
              </p>
              <div className="mt-4">
                <PostingStockOpnameButton
                  opnameId={opnameId}
                  jumlahItem={daftarItem.length}
                  jumlahSelisih={jumlahLebih + jumlahKurang}
                />
              </div>
            </section>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function Ringkas({
  label,
  nilai,
  warna = "text-foreground",
}: {
  label: string;
  nilai: string | number;
  warna?: string;
}) {
  return (
    <div className="rounded-xl border bg-card px-5 py-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${warna}`}>{nilai}</p>
    </div>
  );
}
