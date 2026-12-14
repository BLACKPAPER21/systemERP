"use client";

/* Grafik Penjualan vs Pembelian (Recharts).
 * Data sudah dihitung di server; komponen ini hanya merender.
 * Legenda + total ada di header kartu (LegendaSeri), jadi tidak ada <Legend>.
 * Warna: --chart-1 (Penjualan) & --chart-2 (Pembelian), divalidasi CVD
 * untuk mode terang dan gelap.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatRupiah } from "@/lib/format";

export type TitikGrafik = {
  label: string;
  penjualan: number;
  pembelian: number;
};

const FORMAT_RINGKAS = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const SUMBU = { fill: "var(--muted-foreground)", fontSize: 11 };

export function GrafikArus({ data }: { data: TitikGrafik[] }) {
  const kosong = data.every((d) => d.penjualan === 0 && d.pembelian === 0);

  if (kosong) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg bg-muted/40 text-sm text-muted-foreground">
        Belum ada penjualan atau pembelian pada periode ini.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          barGap={2}
          barCategoryGap="20%"
        >
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tick={SUMBU}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tick={SUMBU}
            tickFormatter={(v: number) => FORMAT_RINGKAS.format(v)}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            formatter={(nilai, nama) => [formatRupiah(Number(nilai)), nama]}
            contentStyle={{
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--popover)",
              color: "var(--popover-foreground)",
              fontSize: 12,
              boxShadow: "0 4px 12px rgb(0 0 0 / 0.08)",
            }}
            labelStyle={{ color: "var(--muted-foreground)", marginBottom: 4 }}
          />
          <Bar
            dataKey="penjualan"
            name="Penjualan"
            fill="var(--chart-1)"
            radius={[4, 4, 0, 0]}
            maxBarSize={14}
          />
          <Bar
            dataKey="pembelian"
            name="Pembelian"
            fill="var(--chart-2)"
            radius={[4, 4, 0, 0]}
            maxBarSize={14}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
