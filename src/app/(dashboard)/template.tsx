/* Animasi perpindahan halaman untuk seluruh area konten.
 *
 * Berbeda dari layout, template dipasang ulang pada setiap navigasi, sehingga
 * satu <ViewTransition> di sini memberi semua halaman animasi masuk/keluar
 * (sidebar dan header di layout tetap diam). "update" menangani perubahan di
 * dalam halaman yang sama: kerangka loading → isi, ganti filter/periode/halaman.
 * Kelas animasi ada di globals.css (blok "Animasi halaman").
 */
import { ViewTransition, type ReactNode } from "react";

export default function Template({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter="konten-masuk"
      exit="konten-keluar"
      update="konten-ganti"
      default="none"
    >
      <div>{children}</div>
    </ViewTransition>
  );
}
