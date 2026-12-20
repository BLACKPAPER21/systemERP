"use client";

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
import { postingStockOpname } from "../actions";

export function PostingStockOpnameButton({
  opnameId,
  jumlahItem,
  jumlahSelisih,
}: {
  opnameId: number;
  jumlahItem: number;
  jumlahSelisih: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function handlePosting() {
    setLoading(true);
    setGalat(null);
    try {
      const hasil = await postingStockOpname(opnameId);
      if (!hasil.ok) {
        setGalat(hasil.pesan ?? "Gagal memposting Stock Opname.");
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setGalat("Terjadi kesalahan saat memposting Stock Opname.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        className="w-full"
        disabled={jumlahItem === 0}
        title={jumlahItem === 0 ? "Catat minimal satu produk dulu" : undefined}
        onClick={() => {
          setGalat(null);
          setOpen(true);
        }}
      >
        Posting Stock Opname
      </Button>
      {jumlahItem === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">Catat minimal satu produk dulu.</p>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Posting stock opname?</DialogTitle>
            <DialogDescription>
              {jumlahItem} produk dihitung,{" "}
              {jumlahSelisih === 0
                ? "semuanya cocok dengan sistem. Saldo stok tidak berubah."
                : `${jumlahSelisih} di antaranya berbeda dari sistem. Saldo stok produk tersebut akan disesuaikan dengan hasil hitung.`}{" "}
              Dokumen tidak bisa diubah setelah diposting.
            </DialogDescription>
          </DialogHeader>

          {galat ? (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {galat}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={loading}>
              Batal
            </Button>
            <Button onClick={handlePosting} disabled={loading}>
              {loading ? "Memposting…" : "Ya, posting"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
