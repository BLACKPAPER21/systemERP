/* Tata letak halaman daftar seragam (NF-19): judul, tombol aksi kanan atas,
 * filter, tabel, penomoran halaman. Milik M1, dipakai seluruh modul.
 */
import type { ReactNode } from "react";

export function PageHeader({
  judul,
  deskripsi,
  aksi,
}: {
  judul: string;
  deskripsi?: string;
  aksi?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{judul}</h1>
        {deskripsi ? (
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{deskripsi}</p>
        ) : null}
      </div>
      {aksi ? <div className="flex shrink-0 flex-wrap items-center gap-2">{aksi}</div> : null}
    </div>
  );
}
