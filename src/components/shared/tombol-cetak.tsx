"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Mencetak halaman aktif; sidebar & header disembunyikan lewat kelas print:hidden di AppShell. */
export function TombolCetak({ label = "Cetak / PDF" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer className="h-4 w-4" aria-hidden />
      {label}
    </Button>
  );
}
