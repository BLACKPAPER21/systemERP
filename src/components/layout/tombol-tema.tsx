"use client";

import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";

import { KUNCI_TEMA } from "@/lib/tema";

/* Tema terang/gelap: kelas `dark` di <html>, pilihan disimpan di localStorage.
 * Tanpa pilihan tersimpan, mengikuti pengaturan sistem (lihat SKRIP_TEMA di
 * root layout, yang memasang kelas sebelum halaman tampil agar tidak berkedip).
 * Ikon diatur CSS (dark:), jadi tidak perlu state dan tidak ada hydration mismatch. */

export function TombolTema() {
  // Cetak selalu memakai tema terang (teks terang di kertas putih tidak terbaca).
  useEffect(() => {
    const html = document.documentElement;
    let tadiGelap = false;
    const sebelum = () => {
      tadiGelap = html.classList.contains("dark");
      html.classList.remove("dark");
    };
    const sesudah = () => {
      if (tadiGelap) html.classList.add("dark");
    };
    window.addEventListener("beforeprint", sebelum);
    window.addEventListener("afterprint", sesudah);
    return () => {
      window.removeEventListener("beforeprint", sebelum);
      window.removeEventListener("afterprint", sesudah);
    };
  }, []);

  function terapkan() {
    const gelap = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem(KUNCI_TEMA, gelap ? "gelap" : "terang");
    } catch {
      // localStorage bisa diblokir (mode privat); tema tetap berlaku untuk sesi ini.
    }
  }

  // Pergantian halus: lingkaran tema baru melebar dari tombol (View Transitions).
  // Browser tanpa API itu memakai transisi warna CSS (.tema-transisi di globals.css).
  function ganti(e: React.MouseEvent<HTMLButtonElement>) {
    const html = document.documentElement;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      terapkan();
      return;
    }
    if (!document.startViewTransition) {
      html.classList.add("tema-transisi");
      terapkan();
      setTimeout(() => html.classList.remove("tema-transisi"), 400);
      return;
    }

    const kotak = e.currentTarget.getBoundingClientRect();
    const x = kotak.left + kotak.width / 2;
    const y = kotak.top + kotak.height / 2;
    const jari = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    // .tema-vt mencopot nama transisi header (globals.css) agar header ikut
    // terbuka bersama lingkaran, bukan berganti tema seketika.
    html.classList.add("tema-vt");
    const transisi = document.startViewTransition(terapkan);
    transisi.finished.finally(() => html.classList.remove("tema-vt"));
    transisi.ready
      .then(() => {
        html.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${jari}px at ${x}px ${y}px)`] },
          { duration: 550, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => {
        // Transisi dibatalkan (mis. klik beruntun); tema tetap sudah berganti.
      });
  }

  return (
    <button
      type="button"
      onClick={ganti}
      aria-label="Ganti tema terang/gelap"
      title="Ganti tema terang/gelap"
      className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Moon className="h-[18px] w-[18px] animate-in spin-in-90 fade-in duration-300 dark:hidden" aria-hidden />
      <Sun className="hidden h-[18px] w-[18px] animate-in spin-in-90 fade-in duration-300 dark:block" aria-hidden />
    </button>
  );
}
