"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { hapusItemOpname } from "../actions";

// ponytail: tanpa dialog konfirmasi — menghapus baris draft cuma berarti hitung ulang.
export function HapusItemButton({ itemId, nama }: { itemId: number; nama: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function hapus() {
    setLoading(true);
    setGalat(null);
    try {
      const hasil = await hapusItemOpname(itemId);
      if (!hasil.ok) {
        setGalat(hasil.pesan ?? "Gagal menghapus baris.");
        return;
      }
      router.refresh();
    } catch {
      setGalat("Gagal menghapus baris.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
    <Button
      variant="ghost"
      size="sm"
      onClick={hapus}
      disabled={loading}
      aria-label={`Hapus hasil hitung ${nama}`}
      title={galat ?? "Hapus lalu hitung ulang"}
      className={galat ? "text-red-600" : "text-muted-foreground hover:text-red-600"}
    >
      <Trash2 className="size-4" />
    </Button>
    {galat ? <p role="alert" className="mt-1 max-w-48 text-xs text-red-600">{galat}</p> : null}
    </>
  );
}
