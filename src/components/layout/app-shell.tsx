"use client";

/* Kerangka aplikasi — milik M1 (PRD §11.3).
 *
 * - Daftar menu tetap SATU BARIS PER MODUL (dengan penanda komentar) agar tiap
 *   kelompok hanya menyunting baris miliknya.
 * - Menu dikelompokkan per proses bisnis (Penjualan, Pembelian, Persediaan, ...)
 *   supaya pengguna awam langsung tahu harus ke mana.
 * - Hak akses TIDAK ditentukan di sini: menyembunyikan menu hanya kenyamanan,
 *   penjaga sebenarnya tetap pageAccess()/requireRole() di tiap halaman.
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileText,
  HandCoins,
  History,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  Package,
  PackageCheck,
  PieChart,
  Receipt,
  ScrollText,
  ShoppingBag,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { LogoMark, LogoTeks } from "./logo";
import { TombolTema } from "@/components/layout/tombol-tema";
import { IndikatorTunda } from "@/components/shared/indikator-tunda";
import { PERAN_LABEL, type PeranRute } from "@/lib/rute";

type Peran = PeranRute;

interface MenuItem {
  href: string;
  label: string;
  roles: Peran[];
  icon: LucideIcon;
  group: string;
}

const SEMUA: Peran[] = ["owner", "gudang", "sales", "keuangan"];

/* Peran per item disalin apa adanya dari menu sebelumnya — jangan diubah
 * tanpa keputusan koordinator (lihat catatan Sales di Produk). */
const MENU: MenuItem[] = [
  // ---- Ringkasan ----
  { href: "/", label: "Dashboard", roles: ["owner", "keuangan"], icon: LayoutDashboard, group: "Ringkasan" }, // M6
  { href: "/panduan", label: "Panduan Penggunaan", roles: SEMUA, icon: LifeBuoy, group: "Ringkasan" }, // M1

  // ---- M4 — Penjualan ----
  { href: "/penjualan/so", label: "Pesanan Penjualan", roles: ["owner", "gudang", "sales", "keuangan"], icon: Receipt, group: "Penjualan" },
  { href: "/penjualan/so/invoice", label: "Faktur Penjualan", roles: ["owner", "keuangan"], icon: FileText, group: "Penjualan" },
  { href: "/master/pelanggan", label: "Pelanggan", roles: ["owner", "sales", "keuangan"], icon: Store, group: "Penjualan" }, // M1

  // ---- M2 — Pembelian ----
  { href: "/pembelian/po", label: "Pesanan Pembelian", roles: ["owner", "gudang", "keuangan"], icon: ShoppingCart, group: "Pembelian" },
  { href: "/pembelian/grn", label: "Penerimaan Barang", roles: ["owner", "gudang", "keuangan"], icon: PackageCheck, group: "Pembelian" },
  { href: "/pembelian/hutang", label: "Hutang Supplier", roles: ["owner", "keuangan"], icon: HandCoins, group: "Pembelian" },
  { href: "/master/supplier", label: "Supplier", roles: ["owner", "gudang", "keuangan"], icon: Building2, group: "Pembelian" }, // M1

  // ---- M3 — Persediaan ----
  // Sales disembunyikan atas keputusan koordinator (menyimpang dari §4.2 yang
  // memberi Sales hak L). Halamannya tetap dapat diakses Sales lewat URL.
  { href: "/master/produk", label: "Produk", roles: ["owner", "gudang", "keuangan"], icon: Package, group: "Persediaan" }, // M1
  { href: "/persediaan/saldo-stok", label: "Saldo Stok", roles: ["owner", "gudang", "keuangan"], icon: Warehouse, group: "Persediaan" },
  { href: "/persediaan/kartu-stok", label: "Kartu Stok", roles: ["owner", "gudang", "keuangan"], icon: History, group: "Persediaan" },
  { href: "/persediaan/peringatan-stok", label: "Stok Menipis", roles: ["owner", "gudang", "keuangan"], icon: AlertTriangle, group: "Persediaan" },
  { href: "/persediaan/stock-opname", label: "Stock Opname", roles: ["owner", "gudang"], icon: ClipboardCheck, group: "Persediaan" },

  // ---- M5 — Keuangan ----
  { href: "/keuangan/pembayaran", label: "Pembayaran & Pelunasan", roles: ["owner", "keuangan"], icon: Wallet, group: "Keuangan" },
  { href: "/keuangan/beban", label: "Beban Operasional", roles: ["owner", "keuangan"], icon: ShoppingBag, group: "Keuangan" },
  { href: "/keuangan/jurnal", label: "Jurnal Umum", roles: ["owner", "keuangan"], icon: BookOpen, group: "Keuangan" },
  { href: "/keuangan/buku-besar", label: "Buku Besar", roles: ["owner", "keuangan"], icon: BookMarked, group: "Keuangan" },
  { href: "/keuangan/laporan", label: "Laporan Keuangan", roles: ["owner", "keuangan"], icon: PieChart, group: "Keuangan" },
  { href: "/master/akun", label: "Bagan Akun", roles: ["owner", "keuangan"], icon: Landmark, group: "Keuangan" }, // M1

  // ---- M1 — Pengaturan ----
  { href: "/master/pengguna", label: "Pengguna", roles: ["owner"], icon: Users, group: "Pengaturan" },
  { href: "/audit", label: "Log Audit", roles: ["owner"], icon: ScrollText, group: "Pengaturan" },
];

/** Item aktif = href terpanjang yang cocok dengan path saat ini. */
function hrefAktif(pathname: string, items: MenuItem[]): string | undefined {
  return items
    .filter((m) =>
      m.href === "/" ? pathname === "/" : pathname === m.href || pathname.startsWith(`${m.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

function Navigasi({ peran, onPilih }: { peran: Peran; onPilih?: () => void }) {
  const pathname = usePathname();
  const items = MENU.filter((m) => m.roles.includes(peran));
  const aktif = hrefAktif(pathname, items);
  const grup = [...new Set(items.map((m) => m.group))];

  return (
    <nav aria-label="Menu utama" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {grup.map((g) => (
        <div key={g}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
            {g}
          </p>
          <ul className="space-y-0.5">
            {items
              .filter((m) => m.group === g)
              .map((m) => {
                const isAktif = m.href === aktif;
                return (
                  <li key={m.href}>
                    <Link
                      href={m.href}
                      onClick={onPilih}
                      aria-current={isAktif ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                        "has-data-tunda:bg-sidebar-accent has-data-tunda:text-sidebar-accent-foreground",
                        isAktif
                          ? "bg-sidebar-primary font-medium text-sidebar-primary-foreground shadow-sm"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <m.icon className="h-4 w-4 shrink-0" aria-hidden />
                      {m.label}
                      <IndikatorTunda />
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Merek() {
  return (
    <Link href="/panduan" className="flex items-center gap-3 px-5 py-5">
      <LogoMark />
      <span>
        <LogoTeks className="block text-sm text-sidebar-accent-foreground" />
        <span className="block text-xs text-sidebar-foreground/60">UMKM Retail & Distribusi</span>
      </span>
    </Link>
  );
}

function inisial(nama: string): string {
  return nama
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((k) => k[0]?.toUpperCase() ?? "")
    .join("");
}

export function AppShell({
  peran,
  nama,
  notifikasi,
  tombolKeluar,
  children,
}: {
  peran: Peran;
  nama: string;
  notifikasi?: ReactNode;
  tombolKeluar: ReactNode;
  children: ReactNode;
}) {
  const [laciTerbuka, setLaciTerbuka] = useState(false);
  const pathname = usePathname();

  // Tutup laci menu HP setiap kali halaman berganti.
  useEffect(() => setLaciTerbuka(false), [pathname]);

  const isiSidebar = (onPilih?: () => void) => (
    <>
      <Merek />
      <Navigasi peran={peran} onPilih={onPilih} />
      <div className="border-t border-sidebar-border px-3 py-3">{tombolKeluar}</div>
    </>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar md:flex print:hidden!">
        {isiSidebar()}
      </aside>

      {laciTerbuka ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Tutup menu"
            className="absolute inset-0 bg-black/40"
            onClick={() => setLaciTerbuka(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-sidebar shadow-xl">
            <button
              type="button"
              aria-label="Tutup menu"
              onClick={() => setLaciTerbuka(false)}
              className="absolute right-3 top-5 rounded-md p-1.5 text-sidebar-foreground hover:bg-sidebar-accent"
            >
              <X className="h-5 w-5" />
            </button>
            {isiSidebar(() => setLaciTerbuka(false))}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header data-kepala-aplikasi className="sticky top-0 z-30 print:hidden flex items-center justify-between gap-3 border-b bg-background/85 px-4 py-3 backdrop-blur md:px-8">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Buka menu"
              onClick={() => setLaciTerbuka(true)}
              className="rounded-md p-2 text-foreground hover:bg-muted md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-sm text-muted-foreground">
              Halo, <span className="font-medium text-foreground">{nama.replace(/\s*\(.*\)$/, "")}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <TombolTema />
            {notifikasi}
            <Link
              href="/panduan"
              className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
            >
              <LifeBuoy className="h-4 w-4" aria-hidden />
              Bantuan
            </Link>
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="grid h-8 w-8 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
              >
                {inisial(nama)}
              </span>
              <span className="hidden text-xs font-medium text-muted-foreground lg:block">
                {PERAN_LABEL[peran]}
              </span>
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8 print:p-0">{children}</main>
      </div>
    </div>
  );
}
