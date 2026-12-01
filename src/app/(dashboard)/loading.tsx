/* Kerangka halaman saat berpindah menu.
 *
 * Next.js menampilkannya seketika di dalam layout (sidebar tetap di tempat)
 * selagi server merender halaman tujuan. Tanpa berkas ini, halaman lama
 * membeku tanpa tanda apa pun selama data diambil dari basis data — terasa
 * seperti aplikasi macet, padahal sedang bekerja.
 */
export default function Memuat() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse">
      <span className="sr-only">Memuat halaman…</span>

      {/* Judul + deskripsi + tombol aksi, meniru PageHeader */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-md bg-muted" />
          <div className="h-4 w-80 max-w-full rounded-md bg-muted" />
        </div>
        <div className="h-9 w-32 shrink-0 rounded-md bg-muted" />
      </div>

      {/* Tabel */}
      <div className="rounded-lg border bg-background">
        <div className="border-b p-4">
          <div className="h-4 w-full rounded bg-muted" />
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex gap-4 border-b p-4 last:border-b-0">
            <div className="h-4 flex-[2] rounded bg-muted" />
            <div className="h-4 flex-[3] rounded bg-muted" />
            <div className="h-4 flex-1 rounded bg-muted" />
            <div className="h-4 flex-1 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
