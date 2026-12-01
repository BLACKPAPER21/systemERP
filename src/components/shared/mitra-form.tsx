"use client";

/* Form tambah/ubah Supplier / Pelanggan (komponen bersama M1).
 * Kode pelanggan dibuat otomatis oleh sistem.
 * Nomor telepon hanya angka dan maksimal 20 digit.
 * Semua kolom wajib diisi sebelum data disimpan.
 */

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormDialog } from "@/components/shared/form-dialog";
import type { AksiHasil, BarisMitra } from "@/lib/aksi";

import { ambilKodePelangganBerikutnya } from "@/app/(dashboard)/master/pelanggan/actions";

export function MitraFormDialog({
  baris,
  trigger,
  judul,
  deskripsi,
  action,
  readOnlyKode,
  kodeOtomatis = false,
}: {
  baris?: BarisMitra;
  trigger: React.ReactNode;
  judul: string;
  deskripsi?: string;
  action: (
    id: number | null,
    raw: {
      kode: string;
      nama: string;
      telepon: string;
      alamat: string;
      aktif: boolean;
    },
  ) => Promise<AksiHasil>;
  readOnlyKode?: boolean;
  kodeOtomatis?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [proses, setProses] = useState(false);
  const [kodeMemuat, setKodeMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  const [form, setForm] = useState({
    kode: baris?.kode ?? "",
    nama: baris?.nama ?? "",
    telepon: baris?.telepon ?? "",
    alamat: baris?.alamat ?? "",
    aktif: baris?.aktif ?? true,
  });

  // Membuka formulir dan mengambil kode pelanggan otomatis.
  async function bukaForm() {
    setOpen(true);
    setGalat(null);

    if (kodeOtomatis && !baris) {
      setKodeMemuat(true);

      try {
        const kodeBaru = await ambilKodePelangganBerikutnya();

        setForm((sebelumnya) => ({
          ...sebelumnya,
          kode: kodeBaru,
        }));
      } catch (error) {
        console.error("Gagal mengambil kode pelanggan:", error);
        setGalat("Gagal mengambil kode pelanggan otomatis.");
      } finally {
        setKodeMemuat(false);
      }
    }
  }

  // Menyimpan data Supplier atau Pelanggan.
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (kodeMemuat || proses) return;

    // Memastikan semua kolom wajib sudah diisi.
    if (
      !form.kode.trim() ||
      !form.nama.trim() ||
      !form.telepon.trim() ||
      !form.alamat.trim()
    ) {
      setGalat(
        "Semua kolom wajib diisi. Silakan lengkapi data terlebih dahulu."
      );
      return;
    }

    // Validasi nomor telepon.
    if (form.telepon.length > 20) {
      setGalat("Nomor telepon maksimal 20 angka.");
      return;
    }

    if (!/^\d+$/.test(form.telepon)) {
      setGalat("Nomor telepon hanya boleh berisi angka.");
      return;
    }

    setProses(true);
    setGalat(null);

    try {
      const hasil = await action(baris?.id ?? null, {
        kode: form.kode.trim(),
        nama: form.nama.trim(),
        telepon: form.telepon.trim(),
        alamat: form.alamat.trim(),
        aktif: form.aktif,
      });

      if (!hasil.ok) {
        setGalat(hasil.pesan ?? "Gagal menyimpan.");
        return;
      }

      setOpen(false);
    } catch (error) {
      console.error("Gagal menyimpan data:", error);
      setGalat("Terjadi kesalahan saat menyimpan data.");
    } finally {
      setProses(false);
    }
  }

  // Form tambah pelanggan tidak menampilkan kolom Kode.
  const sembunyikanKode = kodeOtomatis && !baris;

  return (
    <>
      {/* Tombol membuka formulir */}
      <span onClick={() => void bukaForm()} className="contents">
        {trigger}
      </span>

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        judul={judul}
        deskripsi={
          deskripsi ??
          "Isi data. Kode unik dipakai untuk merujuk dokumen antarmodul."
        }
        galat={galat}
        proses={proses || kodeMemuat}
        onSubmit={onSubmit}
      >
        <div className="grid gap-4">

          {/* Kode */}
          {!sembunyikanKode && (
            <div className="space-y-2">
              <Label htmlFor={`kode-${baris?.id ?? "baru"}`}>
                Kode
              </Label>

              <Input
                id={`kode-${baris?.id ?? "baru"}`}
                value={form.kode}
                onChange={(e) =>
                  setForm({ ...form, kode: e.target.value })
                }
                placeholder="mis. SUP-001"
                disabled={!!baris && !!readOnlyKode}
                required
              />
            </div>
          )}

          {/* 1. Nama */}
          <div className="space-y-2">
            <Label htmlFor={`nama-${baris?.id ?? "baru"}`}>
              Nama
            </Label>

            <Input
              id={`nama-${baris?.id ?? "baru"}`}
              value={form.nama}
              onChange={(e) =>
                setForm({ ...form, nama: e.target.value })
              }
              placeholder="Masukkan nama"
              required
            />
          </div>

          {/* 2. Telepon */}
          <div className="space-y-2">
            <Label htmlFor={`telepon-${baris?.id ?? "baru"}`}>
              Telepon
            </Label>

            <Input
              id={`telepon-${baris?.id ?? "baru"}`}
              type="tel"
              inputMode="numeric"
              maxLength={20}
              value={form.telepon}
              onChange={(e) => {
                const hanyaAngka = e.target.value
                  .replace(/\D/g, "")
                  .slice(0, 20);

                setForm({
                  ...form,
                  telepon: hanyaAngka,
                });
              }}
              placeholder="Masukkan nomor telepon"
              required
            />

            <p className="text-xs text-muted-foreground">
              Hanya angka, maksimal 20 digit.
              ({form.telepon.length}/20)
            </p>
          </div>

          {/* 3. Alamat */}
          <div className="space-y-2">
            <Label htmlFor={`alamat-${baris?.id ?? "baru"}`}>
              Alamat
            </Label>

            <textarea
              id={`alamat-${baris?.id ?? "baru"}`}
              value={form.alamat}
              onChange={(e) =>
                setForm({ ...form, alamat: e.target.value })
              }
              placeholder="Masukkan alamat lengkap"
              rows={3}
              required
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>

          {/* Status Aktif */}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.aktif}
              onChange={(e) =>
                setForm({ ...form, aktif: e.target.checked })
              }
              className="h-4 w-4"
            />
            Aktif
          </label>

        </div>
      </FormDialog>
    </>
  );
}