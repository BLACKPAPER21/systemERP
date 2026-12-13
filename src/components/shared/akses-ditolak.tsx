/* Panel "Akses ditolak" — ditampilkan server-side bila peran tidak sesuai
 * matriks hak akses (PRD §4.2, NF-3). Bukan sekadar tombol yang disembunyikan.
 */
import Link from "next/link";
import { ShieldX } from "lucide-react";

export function AksesDitolak({ pesan }: { pesan?: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border bg-card p-8 text-center shadow-sm">
      <ShieldX className="mx-auto mb-4 h-10 w-10 text-destructive" />
      <h2 className="mb-1 text-lg font-semibold">Akses ditolak</h2>
      <p className="text-sm text-muted-foreground">
        {pesan ??
          "Peran Anda tidak memiliki akses ke halaman ini. Hubungi pemilik usaha bila memerlukan akses."}
      </p>
      <Link
        href="/panduan"
        className="mt-5 inline-block text-sm font-medium text-primary hover:underline"
      >
        Lihat halaman yang bisa Anda buka
      </Link>
    </div>
  );
}
