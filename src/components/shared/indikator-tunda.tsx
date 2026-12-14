"use client";

/* Penanda "sedang diproses". Selama menunggu, elemen <span data-tunda> ada di
 * DOM; CSS (globals.css, blok "Umpan balik klik") memakai :has([data-tunda])
 * untuk menyorot tombol/link itu seketika dan menampilkan garis progres. */
import { useLinkStatus } from "next/link";
import { useFormStatus } from "react-dom";

const PENANDA = <span data-tunda hidden />;

/** Taruh di dalam <Link>. */
export function IndikatorTunda() {
  return useLinkStatus().pending ? PENANDA : null;
}

/** Taruh di dalam tombol submit sebuah <form action={...}>. Bila `nama` diisi,
 * hanya tombol dengan name/value yang sedang dikirim yang ditandai. */
export function IndikatorKirim({ nama, nilai }: { nama?: string; nilai?: string | null }) {
  const { pending, data } = useFormStatus();
  if (!pending) return null;
  if (nama && data?.get(nama) !== nilai) return null;
  return PENANDA;
}
