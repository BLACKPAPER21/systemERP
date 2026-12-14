# Panduan Pengguna SystemERP

SystemERP adalah aplikasi untuk UMKM retail dan distribusi. Pembelian, stok, penjualan, dan keuangan saling terhubung. Setiap transaksi cukup dicatat sekali, lalu stok, jurnal akuntansi, dan laporan keuangan ikut diperbarui otomatis.

Panduan ini menjelaskan cara memakai aplikasi sehari-hari, disusun per peran dan per alur kerja. Versi ringkasnya ada di menu **Panduan Penggunaan** di dalam aplikasi.

---

## 1. Memulai

### Masuk ke aplikasi

1. Buka alamat aplikasi di browser.
2. Isi **Email** dan **Kata Sandi** yang diberikan pemilik usaha, lalu tekan **Masuk**.
3. Untuk mencoba aplikasi, tekan salah satu tombol **Coba sebagai** (Pemilik, Staf Gudang, Kasir / Sales, Staf Keuangan). Formulir terisi otomatis dengan akun contoh. Kata sandi semua akun contoh adalah `demo123`.

### Mengenal tampilan

| Bagian | Fungsi |
|---|---|
| **Menu kiri** | Daftar halaman, dikelompokkan: Ringkasan, Penjualan, Pembelian, Persediaan, Keuangan, Pengaturan. Hanya menu yang boleh dibuka peran Anda yang tampil. Di layar HP, buka lewat tombol ☰. |
| **Ikon bulan / matahari** | Mengganti tema terang dan gelap. Pilihan tersimpan di browser. Sebelum dipilih, tema mengikuti pengaturan perangkat. |
| **Ikon lonceng** | Peringatan produk yang stoknya di bawah batas minimum (Pemilik, Gudang, Keuangan). |
| **Bantuan** | Membuka halaman Panduan Penggunaan. |
| **Keluar** | Di bagian bawah menu kiri. |

### Arti status dokumen

| Status | Artinya |
|---|---|
| **Draft** | Masih bisa diubah atau dihapus. Belum memengaruhi stok maupun keuangan. |
| **Disetujui / Dikonfirmasi** | Sudah dikunci dan siap diproses ke tahap berikutnya. |
| **Tercatat (Posted)** | Sudah final. Stok dan jurnal akuntansi sudah diperbarui dan dokumen tidak bisa diubah lagi. |
| **Dibatalkan** | Tidak berlaku dan tidak memengaruhi apa pun. |

---

## 2. Peran dan hak akses

Setiap akun punya satu peran. Aplikasi menolak aksi di luar peran tersebut, walaupun halamannya dibuka langsung lewat alamat.

| Pekerjaan | Pemilik | Staf Gudang | Kasir / Sales | Staf Keuangan |
|---|:-:|:-:|:-:|:-:|
| Dashboard ringkasan usaha | ✓ | | | ✓ |
| Buat, konfirmasi pesanan penjualan & terbitkan invoice | ✓ | | ✓ | |
| Kelola data pelanggan | ✓ | | ✓ | lihat |
| Buat & setujui pesanan pembelian (PO) | ✓ | lihat | | lihat |
| Catat & posting penerimaan barang (GRN) | | ✓ | | lihat |
| Stock opname | ✓ | ✓ | | |
| Lihat saldo stok, kartu stok, stok menipis | ✓ | ✓ | | ✓ |
| Pembayaran pelanggan, bayar hutang supplier, catat beban | ✓ | | | ✓ |
| Jurnal, buku besar, laporan keuangan, bagan akun | ✓ | | | ✓ |
| Kelola produk & supplier | ✓ | lihat | | lihat |
| Kelola pengguna & lihat log audit | ✓ | | | |

---

## 3. Alur kerja

### 3.1 Menjual barang ke pelanggan

Stok baru berkurang saat invoice terbit, bukan saat pesanan dibuat.

1. **Buat pesanan.** Menu *Pesanan Penjualan* → **Buat Pesanan Baru**. Pilih pelanggan dan tanggal, lalu tambah baris produk. Kolom *Stok Gudang* menunjukkan stok yang tersedia. Pilih skema pembayaran:
   - **Cash**: isi uang yang diterima, kembalian dihitung otomatis.
   - **Utang**: isi berapa kali bayar, tanggal jatuh tempo, dan bayar awal (boleh 0).

   Pesanan tersimpan sebagai **Draft**.
2. **Konfirmasi.** Buka pesanan dari daftar, periksa isinya, lalu tekan **Konfirmasi**.
3. **Terbitkan invoice.** Pada pesanan yang sudah dikonfirmasi, terbitkan invoice. Saat itu juga stok dipotong dan jurnal penjualan serta harga pokok penjualan (HPP) tercatat otomatis. Invoice bisa dilihat dan dicetak dari menu *Faktur Penjualan*.
4. **Terima pembayaran** (penjualan utang). Menu *Pembayaran & Pelunasan* → catat setiap pembayaran pelanggan sampai invoice lunas.

### 3.2 Membeli barang dari supplier

Stok bertambah saat penerimaan barang diposting.

1. **Buat PO** (Pemilik). Menu *Pesanan Pembelian* → buat PO baru, pilih supplier, produk, jumlah, dan harga beli. PO tersimpan sebagai Draft.
2. **Setujui PO** (Pemilik). Setelah disetujui, barang dari PO itu boleh diterima.
3. **Catat barang datang** (Staf Gudang). Menu *Penerimaan Barang* → buat penerimaan dari PO tersebut, lalu isi jumlah yang benar-benar diterima. Penerimaan boleh sebagian dulu.
4. **Posting penerimaan** (Staf Gudang). Stok bertambah, harga pokok rata-rata dihitung ulang, dan hutang ke supplier tercatat.
5. **Bayar hutang** (Pemilik / Keuangan). Menu *Hutang Supplier* menampilkan sisa hutang, lalu pelunasan dicatat di *Pembayaran & Pelunasan*.

### 3.3 Menghitung stok fisik (stock opname)

Gunanya menyamakan stok di sistem dengan jumlah barang yang benar-benar ada di rak.

1. Menu *Stock Opname* → **Buat Stock Opname**. Dokumen baru langsung terbuka.
2. Hitung barang di gudang. Untuk setiap produk, pilih produknya, isi **Jumlah fisik**, lalu tekan **Simpan hasil hitung**. Sebelum disimpan, aplikasi menampilkan stok sistem dan selisihnya: hijau berarti lebih, merah berarti kurang.
3. Salah input? Tekan ikon 🗑 pada baris itu, lalu catat ulang. Ini juga yang dilakukan bila stok produk berubah setelah dihitung (misalnya ada penjualan di tengah opname). Posting akan menolak produk seperti itu sampai dihitung ulang.
4. Setelah selesai, tekan **Posting Stock Opname** lalu konfirmasi. Stok produk yang berselisih disesuaikan dan tercatat di *Kartu Stok* sebagai penyesuaian. Dokumen yang sudah diposting tidak bisa diubah.

> Stok di sistem tidak berubah sama sekali selama dokumen masih Draft.

### 3.4 Mencatat pengeluaran operasional

Untuk listrik, gaji, sewa, dan biaya lain di luar pembelian barang.

1. Menu *Beban Operasional* → isi tanggal, keterangan, dan jumlah.
2. Jurnal kas keluar terbentuk otomatis dan beban langsung mengurangi laba di laporan laba rugi.

---

## 4. Persediaan

| Halaman | Isi |
|---|---|
| **Produk** | Data SKU, nama, satuan, harga jual, dan stok minimum. Pemilik bisa menambah, mengubah, dan menghapus produk. Produk yang sudah pernah dipakai transaksi tidak bisa dihapus. Nonaktifkan lewat **Ubah** agar produk tidak muncul lagi di transaksi baru, sementara riwayatnya tetap utuh. |
| **Saldo Stok** | Stok saat ini, stok minimum, dan harga pokok rata-rata tiap produk. |
| **Kartu Stok** | Riwayat keluar-masuk barang per produk (penerimaan, penjualan, penyesuaian opname) beserta saldo setelah tiap transaksi. |
| **Stok Menipis** | Produk yang stoknya di bawah batas minimum, sebagai pengingat untuk membuat PO. |

---

## 5. Keuangan dan laporan

Semua jurnal dibuat otomatis oleh transaksi. Tidak ada jurnal yang diketik manual, sehingga laporan selalu sesuai dengan dokumen sumbernya.

| Halaman | Isi |
|---|---|
| **Dashboard** | Penjualan, laba bersih, piutang, hutang, dan nilai persediaan untuk periode 7 hari, 30 hari, 3 bulan, atau tahun ini. Ada juga grafik penjualan vs pembelian, dokumen yang perlu tindakan, dan transaksi terakhir. Bisa diekspor ke Excel atau dicetak. |
| **Jurnal Umum** | Daftar jurnal yang terbentuk otomatis. Klik nomor jurnal atau **Lihat sumber** untuk membuka dokumen asalnya. Untuk koreksi, ubah atau batalkan dokumen sumbernya, bukan jurnalnya. |
| **Buku Besar** | Saldo setiap akun, dikelompokkan per jenis akun. Pilih satu akun untuk melihat mutasi dan saldo berjalannya. |
| **Laporan Keuangan** | Laba rugi untuk periode terpilih dan neraca per tanggal akhir periode. Gunakan pilihan cepat *Bulan ini*, *Tahun ini*, atau *Tahun lalu*, atau isi tanggal sendiri. Tekan **Cetak / PDF** untuk mencetak atau menyimpan sebagai PDF. |
| **Bagan Akun** | Daftar akun yang dipakai sistem. |

> Hasil cetak selalu memakai tema terang, walaupun aplikasi sedang dalam mode gelap.

---

## 6. Pengaturan (khusus Pemilik)

- **Pengguna**: menambah akun untuk karyawan dan memilih perannya. Akun yang sudah pernah membuat dokumen tidak bisa dihapus. Nonaktifkan agar aksesnya tertutup tanpa memutus riwayat.
- **Log Audit**: catatan siapa melakukan apa dan kapan untuk setiap perubahan data penting.

---

## 7. Pertanyaan umum

**Kenapa stok belum berkurang padahal pesanan penjualan sudah dibuat?**
Stok baru dipotong saat invoice diterbitkan. Pesanan Draft atau yang baru dikonfirmasi belum memengaruhi stok.

**Kenapa stok belum bertambah padahal penerimaan barang sudah dibuat?**
Penerimaan barang harus diposting dulu oleh Staf Gudang.

**Bagaimana memperbaiki jurnal yang salah?**
Jurnal tidak diubah langsung. Perbaiki atau batalkan dokumen sumbernya. Buka jurnal tersebut dan tekan **Lihat sumber** untuk menemukannya.

**Muncul tulisan "Akses ditolak".**
Halaman itu bukan untuk peran Anda. Lihat tabel di Bagian 2, atau minta Pemilik mengubah peran akun Anda.

**Posting stock opname ditolak karena stok berubah.**
Ada transaksi stok setelah produk itu dihitung. Hapus baris produk tersebut (ikon 🗑), hitung ulang, lalu posting lagi.
