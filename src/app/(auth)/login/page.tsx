/* Halaman masuk — milik M1 (PRD §5.1, NF-2).
 * Akun contoh (seed) ditampilkan sebagai tombol yang mengisi form, agar
 * dosen/penguji bisa mencoba tiap peran tanpa mengetik.
 */
import { redirect } from "next/navigation";
import { BarChart3, Boxes, Receipt, ShieldCheck } from "lucide-react";

import { sesiSaatIni } from "@/auth";
import { LoginForm } from "@/components/auth/login-form";
import { LogoMark, LogoTeks } from "@/components/layout/logo";
import { TombolTema } from "@/components/layout/tombol-tema";
import { ruteAwal } from "@/lib/rute";

// Kredensial demo dibuat oleh seed (PRD §9.6).
const DEMO = [
  { peran: "Pemilik", email: "owner@demo.id" },
  { peran: "Staf Gudang", email: "gudang@demo.id" },
  { peran: "Kasir / Sales", email: "sales@demo.id" },
  { peran: "Staf Keuangan", email: "keuangan@demo.id" },
];

const FITUR = [
  { icon: Receipt, teks: "Penjualan, invoice, dan piutang dalam satu alur" },
  { icon: Boxes, teks: "Stok otomatis bertambah dan berkurang" },
  { icon: BarChart3, teks: "Laporan laba rugi & neraca langsung jadi" },
  { icon: ShieldCheck, teks: "Akses sesuai peran tiap karyawan" },
];

export default async function LoginPage() {
  // Cookie lama yang tidak terbaca dianggap belum masuk — halaman ini
  // harus tetap tampil agar pengguna bisa memulihkan sesinya.
  const session = await sesiSaatIni();
  if (session?.user) {
    redirect(ruteAwal(session.user.peran));
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-sidebar-primary/30 blur-3xl"
        />
        <div className="relative flex items-center gap-3">
          <LogoMark className="h-10 w-10" />
          <LogoTeks className="text-lg text-sidebar-accent-foreground" />
        </div>
        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-tight text-sidebar-accent-foreground">
            Kelola toko dan gudang tanpa ribet.
          </h1>
          <p className="mt-3 text-sidebar-foreground/80">
            Pembelian, stok, penjualan, dan keuangan UMKM saling terhubung —
            catat sekali, semua laporan ikut diperbarui.
          </p>
          <ul className="mt-8 space-y-3">
            {FITUR.map((f) => (
              <li key={f.teks} className="flex items-center gap-3 text-sm">
                <span className="grid h-8 w-8 place-items-center rounded-md bg-sidebar-accent">
                  <f.icon className="h-4 w-4 text-sidebar-primary" aria-hidden />
                </span>
                {f.teks}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-sidebar-foreground/50">
          Sistem ERP Terintegrasi untuk UMKM Retail & Distribusi
        </p>
      </section>

      <section className="relative flex items-center justify-center p-6 sm:p-12">
        <div className="absolute right-4 top-4">
          <TombolTema />
        </div>
        <div className="w-full max-w-sm space-y-8">
          <div className="flex items-center gap-3 lg:hidden">
            <LogoMark className="h-10 w-10" />
            <LogoTeks className="text-lg [&>span]:text-primary" />
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight">Masuk</h2>
            <p className="text-sm text-muted-foreground">
              Gunakan email dan kata sandi yang diberikan pemilik usaha.
            </p>
          </div>
          <LoginForm akunDemo={DEMO} sandiDemo="demo123" />
        </div>
      </section>
    </main>
  );
}
