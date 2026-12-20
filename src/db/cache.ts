/* Cache hasil SELECT di memori server (Drizzle cache, strategi "all").
 *
 * Neon berjarak ~275 ms per kueri; halaman yang dibuka ulang dilayani dari
 * memori. Kebenaran data dijaga dengan tiga aturan:
 *  1. Setiap insert/update/delete pada sebuah tabel menghapus semua cache yang
 *     membaca tabel itu (Drizzle memanggil onMutate).
 *  2. Di dalam transaksi cache tidak dipakai sama sekali, supaya SELECT ... FOR
 *     UPDATE benar-benar mengunci baris dan membaca data terkini.
 *  3. Hasil baca tidak disimpan bila tabelnya berubah (atau sedang diubah oleh
 *     transaksi yang belum commit) sejak kueri itu dimulai. Tanpa ini, kueri
 *     yang membaca data lama sesaat sebelum commit bisa menyimpannya kembali.
 * TTL 60 detik menjadi jaring pengaman untuk penulisan dari luar aplikasi
 * (seed, skrip uji, psql).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { getTableName, is, Table } from "drizzle-orm";
import { Cache, type MutationOption } from "drizzle-orm/cache/core";

const TTL_MS = 60_000;
const MAKS_ENTRI = 500;
/** Penulisan di luar transaksi: anggap "belum commit" selama jeda ini. */
const JEDA_TULIS_TUNGGAL_MS = 3_000;
/** Kueri yang lebih lama dari ini dianggap gagal (tidak disusul put). */
const BATAS_BACA_MS = 30_000;

type Entri = { nilai: unknown; tabel: string[]; kedaluwarsa: number };

/** Berisi nama tabel yang ditulis transaksi aktif; undefined = di luar transaksi. */
const konteksTx = new AsyncLocalStorage<Set<string>>();

/** Salin hasil agar pemanggil tidak bisa mengubah isi cache. Driver node-postgres
 * mengembalikan objek Result (berisi fungsi parser yang tak bisa di-clone),
 * jadi yang disalin hanya baris datanya. */
function salin<T>(nilai: T): T {
  if (nilai && typeof nilai === "object" && "rows" in nilai) {
    return { ...nilai, rows: structuredClone((nilai as { rows: unknown }).rows) };
  }
  return structuredClone(nilai);
}

function namaTabel(tables: MutationOption["tables"]): string[] {
  const daftar = tables === undefined ? [] : Array.isArray(tables) ? tables : [tables];
  return daftar.map((t) => (is(t, Table) ? getTableName(t) : String(t)));
}

export class CacheMemori extends Cache {
  private entri = new Map<string, Entri>();
  /** Versi naik setiap kali tabel ditulis atau transaksi penulisnya selesai. */
  private versiTabel = new Map<string, number>();
  private versi = 0;
  /** Jumlah penulis yang belum selesai per tabel. */
  private sibuk = new Map<string, number>();
  /** Versi saat sebuah kueri gagal ditemukan di cache (awal pembacaan DB).
   * Catatan yang tak pernah disusul put (kueri gagal) kedaluwarsa sendiri. */
  private mulaiBaca = new Map<string, { versi: number; waktu: number }>();

  override strategy() {
    return "all" as const;
  }

  override async get(key: string): Promise<any[] | undefined> {
    if (konteksTx.getStore()) return undefined;
    const e = this.entri.get(key);
    if (e && e.kedaluwarsa > Date.now()) return salin(e.nilai) as any[];
    if (e) this.entri.delete(key);
    const catatan = this.mulaiBaca.get(key);
    // Pembacaan paralel untuk kunci sama memakai versi tertua (paling hati-hati).
    if (!catatan || Date.now() - catatan.waktu > BATAS_BACA_MS) {
      this.mulaiBaca.set(key, { versi: this.versi, waktu: Date.now() });
    }
    return undefined;
  }

  override async put(key: string, nilai: unknown, tables: string[]): Promise<void> {
    const mulai = this.mulaiBaca.get(key)?.versi ?? -1;
    this.mulaiBaca.delete(key);
    if (konteksTx.getStore() || tables.length === 0) return;
    const basi = tables.some(
      (t) => this.sibuk.has(t) || (this.versiTabel.get(t) ?? 0) > mulai,
    );
    if (basi) return;
    if (this.entri.size >= MAKS_ENTRI) {
      this.entri.delete(this.entri.keys().next().value!);
    }
    this.entri.set(key, {
      nilai: salin(nilai),
      tabel: tables,
      kedaluwarsa: Date.now() + TTL_MS,
    });
  }

  override async onMutate({ tables }: MutationOption): Promise<void> {
    const nama = namaTabel(tables);
    const tx = konteksTx.getStore();
    for (const t of nama) {
      if (tx) {
        if (!tx.has(t)) {
          tx.add(t);
          this.tambahSibuk(t, 1);
        }
      } else {
        this.tambahSibuk(t, 1);
        setTimeout(() => this.lepas([t]), JEDA_TULIS_TUNGGAL_MS).unref?.();
      }
    }
    this.hapus(nama);
  }

  /** Jalankan transaksi: cache dimatikan di dalamnya, dibersihkan setelah selesai. */
  async dalamTransaksi<T>(kerja: () => Promise<T>): Promise<T> {
    if (konteksTx.getStore()) return kerja();
    const ditulis = new Set<string>();
    try {
      return await konteksTx.run(ditulis, kerja);
    } finally {
      this.lepas([...ditulis]);
    }
  }

  private lepas(nama: string[]) {
    for (const t of nama) this.tambahSibuk(t, -1);
    this.hapus(nama);
  }

  private tambahSibuk(t: string, d: number) {
    const n = (this.sibuk.get(t) ?? 0) + d;
    if (n > 0) this.sibuk.set(t, n);
    else this.sibuk.delete(t);
  }

  private hapus(nama: string[]) {
    if (nama.length === 0) return;
    this.versi += 1;
    for (const t of nama) this.versiTabel.set(t, this.versi);
    for (const [k, e] of this.entri) {
      if (e.tabel.some((t) => nama.includes(t))) this.entri.delete(k);
    }
  }
}
