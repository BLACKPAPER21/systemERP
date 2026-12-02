"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatRupiah } from "@/lib/format";
import { createSO, type CreateSOItemInput } from "./actions";

export interface CustomerOption {
  id: number | string;
  nama: string;
}

export interface ProductOption {
  id: number | string;
  nama: string;
  hargaJual?: number | string | null;
  stok?: number | string | null;
}

export interface MasterDataOptions {
  success?: boolean;
  customers?: CustomerOption[];
  products?: ProductOption[];
}

interface SOFormProps {
  masterData?: MasterDataOptions;
  customers?: CustomerOption[];
  products?: ProductOption[];
}

interface OrderRow {
  rowId: string;
  productId: string;
  qty: string;
  harga: string;
}

interface SuccessModalData {
  nomor: string;
  metodePembayaran: "cash" | "utang";
  uangDiterima: number;
  uangKembalian: number;
  jumlahCicilan: number;
  tenggat: string | null;
  bayarAwal: number;
  sisaPiutang: number;
  total: number;
}

interface RekomendasiNominal {
  label: string;
  nilai: number;
}

function toNum(val: unknown): number {
  if (val === null || val === undefined || val === "") return 0;
  const cleaned = typeof val === "string" ? val.replace(/,/g, "").trim() : val;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function buildRekomendasiCash(totalTagihan: number): RekomendasiNominal[] {
  if (totalTagihan <= 0) return [];

  const candidates = new Map<number, string>();
  candidates.set(totalTagihan, `Uang Pas (${formatRupiah(totalTagihan)})`);

  const steps = [10_000, 20_000, 50_000, 100_000];
  for (const step of steps) {
    const roundedUp = Math.ceil(totalTagihan / step) * step;
    if (roundedUp >= totalTagihan && !candidates.has(roundedUp)) {
      candidates.set(roundedUp, formatRupiah(roundedUp));
    }
  }

  const fixedBills = [10_000, 20_000, 50_000, 100_000];
  for (const bill of fixedBills) {
    if (bill >= totalTagihan && !candidates.has(bill)) {
      candidates.set(bill, formatRupiah(bill));
    }
  }

  return Array.from(candidates.entries())
    .map(([nilai, label]) => ({ nilai, label }))
    .sort((a, b) => a.nilai - b.nilai)
    .slice(0, 5);
}

export default function SOForm({ masterData, customers, products }: SOFormProps) {
  const router = useRouter();

  const listCustomer = useMemo(() => {
    if (Array.isArray(masterData?.customers)) return masterData.customers;
    if (Array.isArray(customers)) return customers;
    return [];
  }, [masterData, customers]);

  const listProduct = useMemo(() => {
    if (Array.isArray(masterData?.products)) return masterData.products;
    if (Array.isArray(products)) return products;
    return [];
  }, [masterData, products]);

  const tanggalDefault = useMemo(
    () => new Date().toISOString().split("T")[0],
    [],
  );
  const tenggatDefault = useMemo(() => addDaysIso(29), []);

  const [customerId, setCustomerId] = useState<string>("");
  const [tanggal, setTanggal] = useState<string>(tanggalDefault);
  const [metodePembayaran, setMetodePembayaran] = useState<"cash" | "utang">("utang");
  const [uangDiterima, setUangDiterima] = useState<string>("");
  const [jumlahCicilan, setJumlahCicilan] = useState<string>("3");
  const [tenggat, setTenggat] = useState<string>(tenggatDefault);
  const [bayarAwal, setBayarAwal] = useState<string>("0");

  const [rows, setRows] = useState<OrderRow[]>([
    {
      rowId: "row-1",
      productId: "",
      qty: "1",
      harga: "0",
    },
  ]);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [successModal, setSuccessModal] = useState<SuccessModalData | null>(null);

  useEffect(() => {
    if (customerId && !listCustomer.some((c) => String(c.id) === customerId)) {
      setCustomerId("");
    }
  }, [customerId, listCustomer]);

  const produkMap = useMemo(() => {
    const map = new Map<string, ProductOption>();
    for (const p of listProduct) {
      map.set(String(p.id), p);
    }
    return map;
  }, [listProduct]);

  const totalTagihan = useMemo(() => {
    return rows.reduce((sum, r) => {
      const qty = Math.max(0, toNum(r.qty));
      const harga = Math.max(0, toNum(r.harga));
      return sum + qty * harga;
    }, 0);
  }, [rows]);

  const rekomendasiCash = useMemo(
    () => buildRekomendasiCash(totalTagihan),
    [totalTagihan],
  );

  const uangDiterimaNum = Math.max(0, toNum(uangDiterima));
  const uangKembalian = Math.max(0, uangDiterimaNum - totalTagihan);

  const cicilanNum = Math.max(1, Math.floor(toNum(jumlahCicilan) || 1));
  const bayarAwalNum = Math.max(0, toNum(bayarAwal));
  const sisaPiutang = Math.max(0, totalTagihan - bayarAwalNum);
  const estimasiPerTermin = Math.ceil(sisaPiutang / cicilanNum);

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: `row-${Date.now()}-${prev.length + 1}`,
        productId: "",
        qty: "1",
        harga: "0",
      },
    ]);
  };

  const handleRemoveRow = (rowId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  const handleSelectProduct = (rowId: string, newProductId: string) => {
    const prod = produkMap.get(newProductId);
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              productId: newProductId,
              harga: prod ? String(toNum(prod.hargaJual)) : "0",
            }
          : r,
      ),
    );
  };

  const handleChangeRow = (rowId: string, field: "qty" | "harga", value: string) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r)),
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorModal(null);

    if (!customerId) {
      setErrorModal("Silakan pilih pelanggan terlebih dahulu.");
      return;
    }

    const items: CreateSOItemInput[] = [];
    for (const r of rows) {
      const qty = toNum(r.qty);
      const harga = toNum(r.harga);
      const prod = produkMap.get(r.productId);
      const stokTersedia = prod ? toNum(prod.stok) : 0;

      if (!r.productId || qty <= 0) {
        setErrorModal("Pastikan produk dipilih dan kuantitas (Qty) lebih dari 0.");
        return;
      }

      if (prod && stokTersedia > 0 && qty > stokTersedia) {
        setErrorModal(
          `Jumlah stok tidak mencukupi untuk produk "${prod.nama}" (Tersedia: ${stokTersedia}, Diminta: ${qty}).`,
        );
        return;
      }

      items.push({
        productId: r.productId,
        qty,
        harga,
        subtotal: qty * harga,
      });
    }

    if (items.length === 0 || totalTagihan <= 0) {
      setErrorModal("Total tagihan Sales Order harus lebih besar dari 0.");
      return;
    }

    if (metodePembayaran === "cash" && uangDiterimaNum < totalTagihan) {
      setErrorModal("Nominal uang cash pelanggan kurang dari total tagihan Sales Order.");
      return;
    }

    if (metodePembayaran === "utang" && bayarAwalNum >= totalTagihan) {
      setErrorModal(
        "Bayar awal tidak boleh sama dengan atau melebihi total tagihan untuk skema pembayaran utang.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await createSO({
        customerId,
        tanggal,
        total: totalTagihan,
        metodePembayaran,
        uangDiterima: metodePembayaran === "cash" ? uangDiterimaNum : 0,
        uangKembalian: metodePembayaran === "cash" ? uangKembalian : 0,
        jumlahCicilan: metodePembayaran === "utang" ? cicilanNum : 1,
        tenggat: metodePembayaran === "utang" ? tenggat || null : null,
        bayarAwal: metodePembayaran === "utang" ? bayarAwalNum : 0,
        sisaPiutang: metodePembayaran === "utang" ? sisaPiutang : 0,
        items,
      });

      if (!res.success) {
        setErrorModal(res.error || "Gagal menyimpan Sales Order.");
        return;
      }

      setSuccessModal({
        nomor: res.nomor || "SO",
        metodePembayaran: res.pembayaran?.metodePembayaran ?? metodePembayaran,
        uangDiterima: res.pembayaran?.uangDiterima ?? uangDiterimaNum,
        uangKembalian: res.pembayaran?.uangKembalian ?? uangKembalian,
        jumlahCicilan: res.pembayaran?.jumlahCicilan ?? cicilanNum,
        tenggat: res.pembayaran?.tenggat ?? (tenggat || null),
        bayarAwal: res.pembayaran?.bayarAwal ?? bayarAwalNum,
        sisaPiutang: res.pembayaran?.sisaPiutang ?? sisaPiutang,
        total: totalTagihan,
      });
    } catch (err) {
      console.error(err);
      setErrorModal("Terjadi kesalahan sistem saat menyimpan data.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 md:p-8 space-y-6"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-gray-200">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Form Pembuatan Sales Order</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Status Awal: DRAFT (Stok belum terpotong)
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/penjualan/so")}
            className="gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-gray-200">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-800">
              Pelanggan <span className="text-red-500">*</span>
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
              required
            >
              <option value="">-- Pilih Pelanggan --</option>
              {listCustomer.map((c) => (
                <option key={String(c.id)} value={String(c.id)}>
                  {c.nama}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-800">
              Tanggal Transaksi <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>
        </div>

        <div className="space-y-3 pb-6 border-b border-gray-200">
          <h2 className="text-sm font-semibold text-gray-900">Detail Pesanan Barang</h2>

          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-200 text-xs font-semibold text-gray-700">
                  <th className="py-2.5 px-3 text-left border-r border-gray-200 min-w-[240px]">
                    Produk dari Inventory
                  </th>
                  <th className="py-2.5 px-3 text-center border-r border-gray-200 w-28">
                    Stok Gudang
                  </th>
                  <th className="py-2.5 px-3 text-right border-r border-gray-200 w-36">
                    Harga Satuan
                  </th>
                  <th className="py-2.5 px-3 text-center border-r border-gray-200 w-32">
                    Kuantitas (Qty)
                  </th>
                  <th className="py-2.5 px-3 text-right border-r border-gray-200 w-36">
                    Subtotal
                  </th>
                  <th className="py-2.5 px-2 text-center w-14">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const selectedProd = produkMap.get(r.productId);
                  const stokGudang = selectedProd ? toNum(selectedProd.stok) : 0;
                  const hargaNum = Math.max(0, toNum(r.harga));
                  const qtyNum = Math.max(0, toNum(r.qty));
                  const subtotal = qtyNum * hargaNum;

                  return (
                    <tr key={r.rowId} className="border-b last:border-b-0 border-gray-200">
                      <td className="p-2.5 border-r border-gray-200">
                        <select
                          value={r.productId}
                          onChange={(e) => handleSelectProduct(r.rowId, e.target.value)}
                          className="w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">-- Pilih Produk --</option>
                          {listProduct.map((p) => (
                            <option key={String(p.id)} value={String(p.id)}>
                              {p.nama}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="p-2.5 border-r border-gray-200 text-center font-medium text-gray-800">
                        {stokGudang}
                      </td>

                      <td className="p-2.5 border-r border-gray-200 text-right font-mono text-gray-800 whitespace-nowrap">
                        {formatRupiah(hargaNum)}
                      </td>

                      <td className="p-2.5 border-r border-gray-200 text-center">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={r.qty}
                          onChange={(e) => handleChangeRow(r.rowId, "qty", e.target.value)}
                          className="w-20 mx-auto block text-center rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                        />
                      </td>

                      <td className="p-2.5 border-r border-gray-200 text-right font-mono font-medium text-gray-900 whitespace-nowrap">
                        {formatRupiah(subtotal)}
                      </td>

                      <td className="p-2 text-center">
                        <button
                          type="button"
                          disabled={rows.length <= 1}
                          onClick={() => handleRemoveRow(r.rowId)}
                          aria-label="Hapus baris"
                          className="inline-flex items-center justify-center p-1.5 rounded text-rose-500 hover:bg-rose-50 disabled:opacity-35 disabled:pointer-events-none"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddRow}
              className="gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Baris
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-xs font-semibold text-gray-800">
            Skema Pembayaran Pelanggan <span className="text-red-500">*</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
            <button
              type="button"
              onClick={() => setMetodePembayaran("cash")}
              className={`text-left rounded-lg border p-3.5 transition ${
                metodePembayaran === "cash"
                  ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-500"
                  : "border-gray-200 bg-white hover:border-gray-300"
              }`}
            >
              <div className="text-sm font-semibold text-gray-900">Cash</div>
              <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                Hitung uang tunai &amp; kembalian pelanggan
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMetodePembayaran("utang")}
              className={`text-left rounded-lg border p-3.5 transition ${
                metodePembayaran === "utang"
                  ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-500"
                  : "border-gray-200 bg-white hover:border-gray-300"
              }`}
            >
              <div className="text-sm font-semibold text-gray-900">Utang</div>
              <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                Atur jumlah cicilan, tenggat, &amp; bayar awal
              </div>
            </button>
          </div>

          {metodePembayaran === "utang" ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-gray-800">
                  Bayar Berapa Kali <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={jumlahCicilan}
                  onChange={(e) => setJumlahCicilan(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900"
                />
                <p className="text-[11px] text-gray-500">
                  Estimasi per termin: {formatRupiah(estimasiPerTermin)}
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-gray-800">
                  Tenggat <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={tenggat}
                  onChange={(e) => setTenggat(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900"
                />
                <p className="text-[11px] text-gray-500">Batas jatuh tempo pelunasan</p>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-gray-800">
                  Bayar Awal (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={bayarAwal}
                  onChange={(e) => setBayarAwal(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900"
                />
                <p className="text-[11px] text-gray-500">
                  Sisa piutang awal: {formatRupiah(sisaPiutang)}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl items-start">
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-gray-800">
                    Uang Diterima (Rp) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={uangDiterima}
                    onChange={(e) => setUangDiterima(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900"
                  />
                  <p className="text-[11px] text-gray-500">Nominal uang tunai dari pelanggan</p>
                </div>

                {rekomendasiCash.length > 0 && (
                  <div className="space-y-1 pt-0.5">
                    <div className="text-[11px] font-medium text-gray-600">
                      Rekomendasi nominal:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rekomendasiCash.map((item) => {
                        const aktif = uangDiterimaNum === item.nilai;
                        return (
                          <button
                            key={item.nilai}
                            type="button"
                            onClick={() => setUangDiterima(String(item.nilai))}
                            className={`rounded-md border px-2 py-1 text-[11px] font-mono transition ${
                              aktif
                                ? "border-blue-600 bg-blue-600 text-white font-semibold"
                                : "border-gray-300 bg-white text-gray-800 hover:border-blue-400 hover:bg-blue-50/40"
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-gray-800">
                  Uang Kembalian
                </label>
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-mono font-semibold text-gray-900">
                  {formatRupiah(uangKembalian)}
                </div>
                <p className="text-[11px] text-gray-500">Otomatis dihitung dari total tagihan</p>
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-col items-end space-y-3">
          <div className="text-right space-y-0.5">
            <div className="text-[11px] text-gray-500">
              {metodePembayaran === "utang"
                ? `Skema: UTANG • ${cicilanNum}x bayar • Tenggat ${tenggat || "-"}`
                : "Skema: CASH • Tunai"}
            </div>
            <div className="text-xs font-medium text-gray-600">Total Tagihan:</div>
            <div className="text-2xl font-bold text-blue-600 font-mono">
              {formatRupiah(totalTagihan)}
            </div>
            <div className="text-[11px] text-gray-500">
              {metodePembayaran === "utang" ? (
                <>
                  Bayar Awal: {formatRupiah(bayarAwalNum)} • Sisa Piutang:{" "}
                  <span className="text-rose-600 font-medium">{formatRupiah(sisaPiutang)}</span>
                </>
              ) : (
                <>
                  Uang Diterima: {formatRupiah(uangDiterimaNum)} • Kembalian:{" "}
                  <span className="text-emerald-600 font-medium">{formatRupiah(uangKembalian)}</span>
                </>
              )}
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="bg-blue-600 hover:bg-blue-700 text-white gap-2 px-5"
          >
            <Save className="h-4 w-4" />
            {submitting ? "Menyimpan..." : "Simpan SO (Draft)"}
          </Button>
        </div>
      </form>

      {successModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border bg-white p-6 shadow-lg space-y-4">
            <h3 className="text-lg font-bold text-gray-900">
              Sales Order Berhasil Disimpan
            </h3>
            <div className="rounded-lg bg-gray-50 border p-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Nomor SO</span>
                <span className="font-mono font-semibold">{successModal.nomor}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Metode Pembayaran</span>
                <span className="font-medium uppercase">{successModal.metodePembayaran}</span>
              </div>
              {successModal.metodePembayaran === "cash" ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Uang Diterima</span>
                    <span className="font-mono">{formatRupiah(successModal.uangDiterima)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Uang Kembalian</span>
                    <span className="font-mono font-semibold">
                      {formatRupiah(successModal.uangKembalian)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Bayar Awal</span>
                    <span className="font-mono">{formatRupiah(successModal.bayarAwal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Sisa Piutang</span>
                    <span className="font-mono font-semibold">
                      {formatRupiah(successModal.sisaPiutang)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t pt-1.5">
                <span className="font-semibold">Total Tagihan</span>
                <span className="font-mono font-bold text-blue-600">
                  {formatRupiah(successModal.total)}
                </span>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => {
                  setSuccessModal(null);
                  router.push("/penjualan/so");
                  router.refresh();
                }}
              >
                OK
              </Button>
            </div>
          </div>
        </div>
      )}

      {errorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border bg-white p-6 shadow-lg space-y-4">
            <h3 className="text-base font-bold text-red-600">Gagal Menyimpan</h3>
            <p className="text-sm text-gray-700">{errorModal}</p>
            <div className="flex justify-end">
              <Button type="button" onClick={() => setErrorModal(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}