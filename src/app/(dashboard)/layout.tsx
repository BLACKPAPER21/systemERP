/* (dashboard) layout — milik M1 (PRD §11.3).
 *
 * - Melindungi semua halaman di dalam grup ini dengan sesi (NF-2).
 * - Daftar menu (satu baris per modul) ada di src/components/layout/app-shell.tsx.
 */
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";

import { signOut } from "@/auth";
import { AppShell } from "@/components/layout/app-shell";
import { NotifikasiStok } from "@/components/dashboard/notifikasi-stok";
import { getSesi } from "@/lib/auth-guard";
import type { Peran } from "@/lib/auth-guard";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const sesi = await getSesi();
  if (!sesi) {
    redirect("/login"); // NF-2 — semua halaman di grup ini wajib sesi
  }
  const peran = sesi.peran;

  const tombolKeluar = (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <button
        type="submit"
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        Keluar
      </button>
    </form>
  );

  return (
    <AppShell
      peran={peran}
      nama={sesi.nama}
      tombolKeluar={tombolKeluar}
      notifikasi={
        // ---- M6 — Notifikasi stok kritis (baris milik M6) ----
        (["owner", "gudang", "keuangan"] as Peran[]).includes(peran) ? <NotifikasiStok /> : null
      }
    >
      {children}
    </AppShell>
  );
}
