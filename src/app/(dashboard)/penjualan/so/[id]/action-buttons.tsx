"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  CheckCircle,
  FileText,
  Printer,
  XCircle,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import {
  confirmSO,
  generateInvoiceAndCutStock,
  markCashInvoicePaidOnPrint,
} from "./actions";

// ==================== POP-UP ====================

type PopupERPData = {
  jenis: "konfirmasi" | "sukses" | "gagal" | "peringatan";
  judul: string;
  pesan: string;
  teksSetuju?: string;
};

function usePopupERP() {
  const [data, setData] = useState<PopupERPData | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const fokusRef = useRef<HTMLButtonElement>(null);
  const resolverRef = useRef<((jawaban: boolean) => void) | null>(null);
  const aktifRef = useRef(true);
  const id = useId();

  useEffect(() => {
    aktifRef.current = true;

    return () => {
      aktifRef.current = false;
      resolverRef.current?.(false);
      resolverRef.current = null;
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (data) {
      if (!dialog.open) {
        dialog.showModal();
      }

      fokusRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [data]);

  const tampilkanPopup = (isi: PopupERPData): Promise<boolean> => {
    if (!aktifRef.current || resolverRef.current) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setData(isi);
    });
  };

  const tutupPopup = (jawaban: boolean) => {
    const resolve = resolverRef.current;

    if (!resolve) return;

    resolverRef.current = null;
    dialogRef.current?.close();
    setData(null);
    resolve(jawaban);
  };

  const konfirmasi = data?.jenis === "konfirmasi";

  const Ikon =
    data?.jenis === "sukses"
      ? CheckCircle
      : data?.jenis === "gagal"
        ? XCircle
        : AlertTriangle;

  const warna =
    data?.jenis === "sukses"
      ? "bg-emerald-100 text-emerald-700"
      : data?.jenis === "gagal"
        ? "bg-rose-100 text-rose-700"
        : konfirmasi
          ? "bg-blue-100 text-blue-700"
          : "bg-amber-100 text-amber-700";

  const popupERP = (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={`${id}-judul`}
      aria-describedby={`${id}-pesan`}
      onCancel={(event) => {
        event.preventDefault();
        tutupPopup(!konfirmasi);
      }}
      className="m-auto max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
      style={{
        width: "calc(100% - 2rem)",
        maxHeight: "calc(100dvh - 2rem)",
      }}
    >
      {data && (
        <div className="space-y-5 p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${warna}`}
            >
              <Ikon className="h-6 w-6" aria-hidden="true" />
            </span>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                SystemERP
              </p>

              <h2
                id={`${id}-judul`}
                className="text-xl font-bold leading-snug"
              >
                {data.judul}
              </h2>
            </div>
          </div>

          <p
            id={`${id}-pesan`}
            className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600"
          >
            {data.pesan}
          </p>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {konfirmasi && (
              <button
                ref={fokusRef}
                type="button"
                onClick={() => tutupPopup(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
              >
                Batal
              </button>
            )}

            <button
              ref={konfirmasi ? undefined : fokusRef}
              type="button"
              onClick={() => tutupPopup(true)}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {data.teksSetuju ??
                (konfirmasi ? "Ya, lanjutkan" : "Mengerti")}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );

  return { tampilkanPopup, popupERP };
}

// ==================== TIPE DATA ====================

export interface InvoiceInfoCetak {
  id: number;
  nomor: string;
  tanggal: Date | string;
  jatuhTempo: Date | string;
  total: number | string;
  status: string;
  statusBayar: string;
}

export interface ItemCetakInvoice {
  id: number | string;
  productId?: number | string | null;
  namaProduk?: string | null;
  hargaSatuan: number | string;
  qty: number | string;
  subtotal: number | string;
}

interface SOActionButtonsProps {
  soId: number;
  nomorSO: string;
  tanggalSO: Date | string;
  namaCustomer?: string | null;
  totalSO: number | string;
  metodePembayaran?: string | null;
  items: ItemCetakInvoice[];
  invoice?: InvoiceInfoCetak | null;
  status: string;
}

// ==================== FUNGSI PEMBANTU ====================

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatTanggalID(val: Date | string): string {
  const d = new Date(val);

  if (Number.isNaN(d.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
  }).format(d);
}

function toSafeNumber(val: unknown): number {
  const num = Number(val ?? 0);

  return Number.isFinite(num) ? num : 0;
}

// ==================== KOMPONEN UTAMA ====================

export default function SOActionButtons({
  soId,
  nomorSO,
  tanggalSO,
  namaCustomer,
  totalSO,
  metodePembayaran,
  items,
  invoice,
  status,
}: SOActionButtonsProps) {
  const router = useRouter();

  const { tampilkanPopup, popupERP } = usePopupERP();
  const prosesRef = useRef(false);

  const [isLoading, setIsLoading] = useState(false);

  const [statusBayarAktif, setStatusBayarAktif] = useState<string>(
    invoice?.statusBayar ?? "belum",
  );

  // ==================== KONFIRMASI SO ====================

  const handleConfirm = async () => {
    if (prosesRef.current) return;

    prosesRef.current = true;

    try {
      const isSure = await tampilkanPopup({
        jenis: "konfirmasi",
        judul: "Konfirmasi Sales Order",
        pesan:
          "Apakah Anda yakin ingin mengkonfirmasi Sales Order ini?\n\nSetelah dikonfirmasi, dokumen ini akan dikunci dan siap untuk diteruskan menjadi Invoice & pemotongan stok gudang.",
        teksSetuju: "Ya, konfirmasi",
      });

      if (!isSure) return;

      setIsLoading(true);

      const res = await confirmSO(soId);

      setIsLoading(false);

      if (res.success) {
        const dibaca = await tampilkanPopup({
          jenis: "sukses",
          judul: "Sales Order berhasil dikonfirmasi",
          pesan: "Status SO telah berubah menjadi CONFIRMED.",
          teksSetuju: "Selesai",
        });

        if (dibaca) {
          router.refresh();
        }
      } else {
        await tampilkanPopup({
          jenis: "gagal",
          judul: "Konfirmasi belum berhasil",
          pesan: res.error || "Gagal mengkonfirmasi Sales Order.",
        });
      }
    } catch {
      setIsLoading(false);

      await tampilkanPopup({
        jenis: "gagal",
        judul: "Hasil konfirmasi belum dapat dipastikan",
        pesan:
          "Terjadi gangguan saat menghubungi server. Muat ulang dan periksa status SO sebelum mencoba lagi.",
      });
    } finally {
      prosesRef.current = false;
      setIsLoading(false);
    }
  };

  // ==================== PROSES INVOICE ====================

  const handleGenerateInvoice = async () => {
    if (prosesRef.current) return;

    prosesRef.current = true;

    try {
      const isSure = await tampilkanPopup({
        jenis: "konfirmasi",
        judul: "Terbitkan invoice dan potong stok?",
        pesan:
          "Memproses ke Invoice akan otomatis memotong stok fisik di gudang sejumlah pesanan ini.\n\nLanjutkan proses?",
        teksSetuju: "Ya, proses invoice",
      });

      if (!isSure) return;

      setIsLoading(true);

      const res = await generateInvoiceAndCutStock(soId);

      setIsLoading(false);

      if (res.success) {
        const dibaca = await tampilkanPopup({
          jenis: "sukses",
          judul: "Invoice berhasil diterbitkan",
          pesan:
            "Invoice telah diterbitkan dan stok gudang telah terpotong otomatis.",
          teksSetuju: "Selesai",
        });

        if (dibaca) {
          router.refresh();
        }
      } else {
        await tampilkanPopup({
          jenis: "gagal",
          judul: "Invoice belum berhasil diproses",
          pesan: res.error || "Gagal menerbitkan invoice.",
        });
      }
    } catch {
      setIsLoading(false);

      await tampilkanPopup({
        jenis: "gagal",
        judul: "Hasil pemrosesan belum dapat dipastikan",
        pesan:
          "Terjadi gangguan saat menghubungi server. Periksa invoice dan stok sebelum mengulangi proses.",
      });
    } finally {
      prosesRef.current = false;
      setIsLoading(false);
    }
  };

  // ==================== CETAK INVOICE ====================

  const handleCetakInvoice = async () => {
    if (prosesRef.current) return;

    prosesRef.current = true;

    let printWin: Window | null = null;

    try {
      // Buka jendela langsung dari klik pengguna.
      printWin = window.open("", "_blank", "width=900,height=700");

      if (!printWin) {
        await tampilkanPopup({
          jenis: "peringatan",
          judul: "Jendela cetak diblokir",
          pesan:
            "Izinkan pop-up browser untuk situs ini, lalu klik Cetak Invoice kembali.",
        });

        return;
      }

      let statusBayarTerbaru = statusBayarAktif;

      if (
        metodePembayaran === "cash" &&
        invoice &&
        statusBayarTerbaru !== "lunas"
      ) {
        setIsLoading(true);

        const res = await markCashInvoicePaidOnPrint(soId);

        setIsLoading(false);

        if (res.success) {
          const statusDariServer = res.statusBayar;

          // Jangan mencetak dengan status lama jika server
          // tidak memberikan status pembayaran terbaru.
          if (statusDariServer === undefined) {
            printWin.close();

            await tampilkanPopup({
              jenis: "peringatan",
              judul: "Status pembayaran belum tersedia",
              pesan:
                "Server belum mengirim status pembayaran terbaru. Halaman akan diperbarui; periksa status invoice sebelum mencetak kembali.",
            });

            router.refresh();
            return;
          }

          // Gunakan status yang benar-benar dikirim server.
          statusBayarTerbaru = statusDariServer;
          setStatusBayarAktif(statusDariServer);

          router.refresh();
        } else {
          printWin.close();

          await tampilkanPopup({
            jenis: "gagal",
            judul: "Status pembayaran belum diperbarui",
            pesan:
              (res.error ||
                "Gagal memperbarui status pembayaran invoice.") +
              "\n\nPencetakan ditunda. Periksa status pembayaran sebelum mencoba lagi.",
          });

          return;
        }
      }

      if (printWin.closed) return;

      const safeItems = Array.isArray(items) ? items : [];

      const nomorInv = invoice?.nomor || `INV-${nomorSO}`;

      const tglInv = invoice?.tanggal
        ? formatTanggalID(invoice.tanggal)
        : formatTanggalID(tanggalSO);

      const jatuhTempoInv = invoice?.jatuhTempo
        ? formatTanggalID(invoice.jatuhTempo)
        : "-";

      const nominalInv = toSafeNumber(invoice?.total ?? totalSO ?? 0);

      const isLunas = statusBayarTerbaru === "lunas";
      const statusBayarInv = isLunas ? "Lunas" : "Belum Lunas";

      const rowsHtml =
        safeItems.length > 0
          ? safeItems
              .map((item, idx) => {
                const hargaSatuanNum = toSafeNumber(item.hargaSatuan);
                const qtyNum = toSafeNumber(item.qty);

                const subtotalNum =
                  item.subtotal !== undefined && item.subtotal !== null
                    ? toSafeNumber(item.subtotal)
                    : hargaSatuanNum * qtyNum;

                const namaProdukText =
                  typeof item.namaProduk === "string" &&
                  item.namaProduk.trim() !== ""
                    ? item.namaProduk.trim()
                    : `Produk #${escapeHtml(
                        item.productId ?? item.id ?? idx + 1,
                      )}`;

                return `
                  <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td>${escapeHtml(namaProdukText)}</td>
                    <td style="text-align:right;font-family:monospace;">
                      ${escapeHtml(formatRupiah(hargaSatuanNum))}
                    </td>
                    <td style="text-align:center;">
                      ${escapeHtml(qtyNum)}
                    </td>
                    <td style="text-align:right;font-family:monospace;font-weight:600;">
                      ${escapeHtml(formatRupiah(subtotalNum))}
                    </td>
                  </tr>
                `;
              })
              .join("")
          : `
            <tr>
              <td colspan="5" style="text-align:center;color:#6b7280;padding:14px;">
                Tidak ada item produk pada dokumen ini.
              </td>
            </tr>
          `;

      printWin.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8" />
          <title>Invoice - ${escapeHtml(nomorInv)}</title>

          <style>
            body {
              font-family: Arial, Helvetica, sans-serif;
              color: #111827;
              padding: 28px;
              margin: 0;
            }

            .header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 2px solid #15803d;
              padding-bottom: 14px;
              margin-bottom: 20px;
            }

            .title {
              font-size: 20px;
              font-weight: 700;
              margin: 0 0 4px 0;
            }

            .subtitle {
              font-size: 12px;
              color: #6b7280;
              margin: 0;
            }

            .badge-lunas {
              display: inline-block;
              padding: 4px 10px;
              border-radius: 6px;
              background: #f0fdf4;
              color: #15803d;
              border: 1px solid #bbf7d0;
              font-size: 11px;
              font-weight: 700;
              text-transform: uppercase;
            }

            .badge-belum {
              display: inline-block;
              padding: 4px 10px;
              border-radius: 6px;
              background: #fff1f2;
              color: #be123c;
              border: 1px solid #fecdd3;
              font-size: 11px;
              font-weight: 700;
              text-transform: uppercase;
            }

            .meta-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 12px 24px;
              background: #f9fafb;
              border: 1px solid #e5e7eb;
              border-radius: 8px;
              padding: 14px 16px;
              margin-bottom: 20px;
              font-size: 12px;
            }

            .meta-label {
              font-size: 10px;
              text-transform: uppercase;
              color: #6b7280;
              font-weight: 700;
              margin-bottom: 2px;
            }

            .meta-value {
              font-size: 13px;
              font-weight: 600;
              color: #111827;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
            }

            th,
            td {
              border: 1px solid #d1d5db;
              padding: 8px 10px;
              font-size: 12px;
            }

            th {
              background: #f3f4f6;
              text-align: left;
              font-weight: 700;
            }

            .summary-box {
              margin-left: auto;
              width: 280px;
              border: 1px solid #d1d5db;
              border-radius: 8px;
              padding: 12px 16px;
              background: #f9fafb;
              text-align: right;
            }

            .summary-label {
              font-size: 11px;
              color: #6b7280;
              margin-bottom: 4px;
            }

            .summary-total {
              font-size: 20px;
              font-weight: 700;
              color: #15803d;
            }

            .footer {
              margin-top: 24px;
              padding-top: 10px;
              border-top: 1px solid #e5e7eb;
              font-size: 11px;
              color: #6b7280;
              text-align: right;
            }

            @media print {
              body {
                padding: 0;
              }
            }
          </style>
        </head>

        <body>
          <div class="header">
            <div>
              <h1 class="title">INVOICE PENJUALAN</h1>

              <p class="subtitle">
                Nomor Invoice:
                <strong>${escapeHtml(nomorInv)}</strong>
                &bull;
                Ref SO:
                <strong>${escapeHtml(nomorSO)}</strong>
              </p>
            </div>

            <span class="${isLunas ? "badge-lunas" : "badge-belum"}">
              ${escapeHtml(statusBayarInv)}
            </span>
          </div>

          <div class="meta-grid">
            <div>
              <div class="meta-label">Pelanggan</div>
              <div class="meta-value">
                ${escapeHtml(namaCustomer || "-")}
              </div>
            </div>

            <div>
              <div class="meta-label">Tanggal Invoice</div>
              <div class="meta-value">
                ${escapeHtml(tglInv)}
              </div>
            </div>

            <div>
              <div class="meta-label">Jatuh Tempo</div>
              <div class="meta-value">
                ${escapeHtml(jatuhTempoInv)}
              </div>
            </div>

            <div>
              <div class="meta-label">Status Pembayaran</div>
              <div class="meta-value">
                ${escapeHtml(statusBayarInv)}
              </div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width:44px;text-align:center;">No</th>
                <th>Nama Produk</th>
                <th style="text-align:right;">Harga Satuan</th>
                <th style="width:70px;text-align:center;">Qty</th>
                <th style="text-align:right;">Subtotal</th>
              </tr>
            </thead>

            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="summary-box">
            <div class="summary-label">Total Tagihan Invoice</div>
            <div class="summary-total">
              ${escapeHtml(formatRupiah(nominalInv))}
            </div>
          </div>

          <div class="footer">
            Dicetak pada:
            ${escapeHtml(new Date().toLocaleString("id-ID"))}
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
        </html>
      `);

      printWin.document.close();
    } catch {
      printWin?.close();
      setIsLoading(false);

      await tampilkanPopup({
        jenis: "gagal",
        judul: "Invoice belum dapat dicetak",
        pesan:
          "Terjadi gangguan saat menyiapkan invoice. Periksa status pembayaran sebelum mencoba mencetak kembali.",
      });
    } finally {
      prosesRef.current = false;
      setIsLoading(false);
    }
  };

  // ==================== TAMPILAN ====================

  return (
    <div className="flex flex-wrap gap-3 items-center">
      {popupERP}

      {status === "draft" && (
        <>
          <Button
            onClick={handleConfirm}
            disabled={isLoading}
            className="bg-blue-600 hover:bg-blue-700 flex items-center gap-2"
          >
            <CheckCircle className="h-4 w-4" />
            {isLoading ? "Memproses..." : "Konfirmasi SO"}
          </Button>

          {/* Fungsi pembatalan belum tersedia pada kode asal. */}
          <Button
            variant="outline"
            className="text-red-500 border-red-200 hover:bg-red-50 flex items-center gap-2"
          >
            <XCircle className="h-4 w-4" />
            Batalkan SO
          </Button>
        </>
      )}

      {status === "confirmed" && (
        <Button
          onClick={handleGenerateInvoice}
          disabled={isLoading}
          variant="outline"
          className="border-green-500 text-green-700 hover:bg-green-50 flex items-center gap-2"
        >
          <FileText className="h-4 w-4" />
          {isLoading
            ? "Memotong Stok..."
            : "Proses ke Invoice & Surat Jalan"}
        </Button>
      )}

      {status === "invoiced" && (
        <>
          <div className="text-sm font-medium text-green-700 px-4 py-2 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
            <CheckCircle className="h-4 w-4" />
            Invoice &amp; Pemotongan Stok Selesai
          </div>

          <Button
            type="button"
            onClick={handleCetakInvoice}
            disabled={isLoading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2"
          >
            <Printer className="h-4 w-4" />
            {isLoading ? "Memperbarui Status..." : "Cetak Invoice"}
          </Button>
        </>
      )}
    </div>
  );
}