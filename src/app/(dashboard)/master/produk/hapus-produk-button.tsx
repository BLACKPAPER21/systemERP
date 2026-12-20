"use client";

/* Tombol hapus produk — hanya tampil bagi Owner. Penjaga sebenarnya ada di
 * server (hapusProduk): produk yang sudah dipakai transaksi ditolak.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { hapusProduk } from "./actions";

export function HapusProdukButton({ id, nama }: { id: number; nama: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function onHapus() {
    setProses(true);
    setGalat(null);
    try {
      const hasil = await hapusProduk(id);
      if (!hasil.ok) {
        setGalat(hasil.pesan ?? "Gagal menghapus produk.");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setGalat("Terjadi kesalahan saat menghapus produk.");
    } finally {
      setProses(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="text-red-600 hover:text-red-700"
        onClick={() => {
          setGalat(null);
          setOpen(true);
        }}
      >
        Hapus
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus produk?</DialogTitle>
            <DialogDescription>
              Produk <span className="font-medium">{nama}</span> akan dihapus
              permanen. Produk yang sudah pernah dipakai di pesanan, penerimaan
              barang, atau kartu stok tidak dapat dihapus. Nonaktifkan saja lewat
              tombol Ubah.
            </DialogDescription>
          </DialogHeader>

          {galat ? (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {galat}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={proses}>
              Batal
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={onHapus}
              disabled={proses}
            >
              {proses ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
