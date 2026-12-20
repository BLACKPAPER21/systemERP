import { z } from "zod";

import { skemaId, skemaTanggal } from "./pembelian";

/* Validasi createSO (NF-4). Harga, subtotal, dan total TIDAK diterima dari
 * klien: server menghitungnya dari harga jual produk di database. */
const rupiah = z.number().min(0).max(999_999_999_999.99);

export const skemaSO = z
  .object({
    customerId: z.coerce.number().pipe(skemaId),
    tanggal: skemaTanggal,
    metodePembayaran: z.enum(["cash", "utang"]).default("cash"),
    uangDiterima: rupiah.default(0),
    jumlahCicilan: z.number().int().min(1).max(60).default(1),
    tenggat: skemaTanggal.nullish(),
    bayarAwal: rupiah.default(0),
    items: z
      .array(
        z.object({
          productId: z.coerce.number().pipe(skemaId),
          qty: z.number().positive("Jumlah barang harus lebih dari 0.").max(1_000_000).multipleOf(0.01),
        }),
      )
      .min(1, "Pesanan minimal berisi satu barang.")
      .max(100),
  })
  .refine((d) => d.metodePembayaran === "cash" || !!d.tenggat, {
    message: "Isi tanggal tenggat pembayaran untuk penjualan utang.",
  });

export type InputSO = z.input<typeof skemaSO>;
