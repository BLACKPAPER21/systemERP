/* Logo SystemERP: tiga lapisan bertumpuk = pembelian, persediaan, penjualan &
 * keuangan yang menyatu dalam satu sistem. Lapisan teratas beraksen amber.
 * SVG yang sama dipakai untuk favicon (src/app/icon.svg). */
import { useId } from "react";

import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  // id unik per logo: gradient di dalam elemen display:none tidak dirender,
  // jadi id kembar bisa membuat logo lain yang terlihat kehilangan warnanya.
  const id = useId().replace(/:/g, "");
  const bg = `${id}-bg`;
  const top = `${id}-top`;
  return (
    <svg viewBox="0 0 32 32" className={cn("h-9 w-9 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#6366F1" />
          <stop offset="1" stopColor="#3730A3" />
        </linearGradient>
        <linearGradient id={top} x1="16" y1="6" x2="16" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FCD34D" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${bg})`} />
      <path d="M6.5 19.75 16 24.5l9.5-4.75" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.5 15.75 16 20.5l9.5-4.75" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 6.5 25.5 11.25 16 16 6.5 11.25Z" fill={`url(#${top})`} stroke={`url(#${top})`} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function LogoTeks({ className }: { className?: string }) {
  return (
    <span className={cn("font-semibold tracking-tight", className)}>
      System<span className="text-amber-400">ERP</span>
    </span>
  );
}
