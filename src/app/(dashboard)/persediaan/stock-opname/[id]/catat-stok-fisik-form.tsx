"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatAngka } from "@/lib/format";
import { catatStokFisik } from "../actions";

type Produk = {
  id: number;
  sku: string;
  nama: string;
  satuan: string;
  stokSaatIni: string;
};

type Props = {
  opnameId: number;
  daftarProduk: Produk[];
};

type Pesan = { ok: boolean; teks: string } | null;

export function CatatStokFisikForm({ opnameId, daftarProduk }: Props) {
  const router = useRouter();

  const [productId, setProductId] = useState("");
  const [qtyFisik, setQtyFisik] = useState("");
  const [keterangan, setKeterangan] = useState("");
  const [pesan, setPesan] = useState<Pesan>(null);
  const [loading, setLoading] = useState(false);

  const produkTerpilih = daftarProduk.find((produk) => produk.id === Number(productId));
  const selisih =
    produkTerpilih && qtyFisik.trim() !== "" && !Number.isNaN(Number(qtyFisik))
      ? Number(qtyFisik) - Number(produkTerpilih.stokSaatIni)
      : null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPesan(null);

    if (!productId) {
      setPesan({ ok: false, teks: "Pilih produk terlebih dahulu." });
      return;
    }
    if (qtyFisik.trim() === "") {
      setPesan({ ok: false, teks: "Jumlah stok fisik wajib diisi." });
      return;
    }

    setLoading(true);
    try {
      const hasil = await catatStokFisik({
        opnameId,
        productId: Number(productId),
        qtyFisik,
        keterangan,
      });

      if (!hasil.ok) {
        setPesan({ ok: false, teks: hasil.pesan ?? "Gagal mencatat stok fisik." });
        return;
      }

      setPesan({ ok: true, teks: `${produkTerpilih?.nama ?? "Produk"} tercatat.` });
      setProductId("");
      setQtyFisik("");
      setKeterangan("");
      router.refresh();
    } catch {
      setPesan({ ok: false, teks: "Terjadi kesalahan saat menyimpan data." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-semibold">Catat Stok Fisik</h2>

      {daftarProduk.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Semua produk aktif sudah dihitung. Lanjutkan dengan posting di bawah.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="produk">Produk</Label>
            <select
              id="produk"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setPesan(null);
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              disabled={loading}
            >
              <option value="">Pilih produk…</option>
              {daftarProduk.map((produk) => (
                <option key={produk.id} value={produk.id}>
                  {produk.sku} · {produk.nama}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              {daftarProduk.length} produk belum dihitung
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qty">
              Jumlah fisik{produkTerpilih ? ` (${produkTerpilih.satuan})` : ""}
            </Label>
            <Input
              id="qty"
              type="number"
              min="0"
              step={produkTerpilih?.satuan.toLowerCase() === "pcs" ? "1" : "0.01"}
              inputMode="decimal"
              value={qtyFisik}
              onChange={(e) => setQtyFisik(e.target.value)}
              placeholder="Hasil hitung di gudang"
              disabled={loading}
            />
          </div>

          {produkTerpilih ? (
            <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted p-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Stok sistem</dt>
                <dd className="font-semibold tabular-nums">
                  {formatAngka(produkTerpilih.stokSaatIni)} {produkTerpilih.satuan}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Selisih</dt>
                <dd
                  className={`font-semibold tabular-nums ${
                    selisih === null
                      ? "text-muted-foreground"
                      : selisih > 0
                        ? "text-emerald-600"
                        : selisih < 0
                          ? "text-red-600"
                          : ""
                  }`}
                >
                  {selisih === null
                    ? "—"
                    : selisih === 0
                      ? "Cocok"
                      : `${selisih > 0 ? "+" : ""}${formatAngka(selisih)}`}
                </dd>
              </div>
            </dl>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="keterangan">
              Keterangan <span className="font-normal text-muted-foreground">(opsional)</span>
            </Label>
            <Input
              id="keterangan"
              type="text"
              maxLength={200}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="mis. 2 pcs rusak di rak B"
              disabled={loading}
            />
          </div>

          {pesan ? (
            <p
              role={pesan.ok ? "status" : "alert"}
              className={`rounded-md border p-2.5 text-sm ${
                pesan.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {pesan.teks}
            </p>
          ) : null}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Menyimpan…" : "Simpan hasil hitung"}
          </Button>
        </form>
      )}
    </section>
  );
}
