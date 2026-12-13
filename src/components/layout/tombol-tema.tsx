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

  function ganti() {
    const gelap = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem(KUNCI_TEMA, gelap ? "gelap" : "terang");
    } catch {
      // localStorage bisa diblokir (mode privat); tema tetap berlaku untuk sesi ini.
    }
  }

  return (
    <button
      type="button"
      onClick={ganti}
      aria-label="Ganti tema terang/gelap"
      title="Ganti tema terang/gelap"
      className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Moon className="h-[18px] w-[18px] dark:hidden" aria-hidden />
      <Sun className="hidden h-[18px] w-[18px] dark:block" aria-hidden />
    </button>
  );
}
