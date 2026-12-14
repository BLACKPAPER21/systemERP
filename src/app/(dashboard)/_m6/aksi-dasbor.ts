"use server";

import { cookies } from "next/headers";

import { requireRole } from "@/lib/auth-guard";

import { KUKI_DASBOR, bacaStatusDasbor, rapikanStatus } from "./status-dasbor";

/** Ubah pilihan dashboard. Field yang tidak dikirim memakai nilai lama;
 * selain tombol halaman, setiap perubahan kembali ke halaman 1.
 * Mengubah cookie di Server Action membuat Next merender ulang halaman. */
export async function aturDasbor(formData: FormData) {
  await requireRole(["owner", "keuangan"]);
  const lama = await bacaStatusDasbor();
  const baru = formData.has("reset")
    ? rapikanStatus({ periode: lama.periode })
    : rapikanStatus({
        periode: formData.get("periode") ?? lama.periode,
        q: formData.get("q") ?? lama.q,
        jenis: formData.get("jenis") ?? lama.jenis,
        halaman: formData.get("halaman") ?? 1,
      });
  (await cookies()).set(KUKI_DASBOR, JSON.stringify(baru), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}
