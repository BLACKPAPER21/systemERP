"use client";

/* Penanda "sedang membuka" untuk <Link>. Taruh di dalam Link; selama navigasi
 * belum selesai elemen ini ada di DOM, dan CSS (globals.css, blok "Umpan balik
 * klik") memakai :has([data-tunda]) untuk menyorot link itu seketika dan
 * menampilkan garis progres tipis di atas halaman. */
import { useLinkStatus } from "next/link";

export function IndikatorTunda() {
  const { pending } = useLinkStatus();
  return pending ? <span data-tunda hidden /> : null;
}
