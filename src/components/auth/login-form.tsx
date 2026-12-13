"use client";

import { useState } from "react";
import { getSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ruteAwal } from "@/lib/rute";

export interface AkunDemo {
  peran: string;
  email: string;
}

export function LoginForm({
  akunDemo = [],
  sandiDemo,
}: {
  akunDemo?: AkunDemo[];
  sandiDemo?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [galat, setGalat] = useState<string | null>(null);
  const [proses, setProses] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGalat(null);
    setProses(true);
    try {
      const hasil = await signIn("credentials", {
        redirect: false,
        email,
        password,
      });
      if (hasil?.error) {
        setGalat("Email atau kata sandi salah.");
        setProses(false);
        return;
      }
      // Tujuan mengikuti peran (PRD §4.2) — peta lengkapnya di src/lib/rute.ts
      const sesi = await getSession();
      // proses dibiarkan true: tombol tetap "Memproses..." sampai halaman
      // tujuan terbuka, agar pengguna tidak mengira login gagal lalu klik ulang.
      router.push(ruteAwal(sesi?.user?.peran));
      router.refresh();
    } catch {
      setGalat("Gagal masuk — coba lagi.");
      setProses(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@usaha.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Kata Sandi</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {galat ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {galat}
          </p>
        ) : null}
        <Button type="submit" className="h-10 w-full" disabled={proses}>
          {proses ? "Memproses..." : "Masuk"}
        </Button>
      </form>

      {akunDemo.length > 0 && sandiDemo ? (
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Coba sebagai (akun contoh):
          </p>
          <div className="grid grid-cols-2 gap-2">
            {akunDemo.map((a) => (
              <button
                key={a.email}
                type="button"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(sandiDemo);
                  setGalat(null);
                }}
                className={
                  "rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:border-primary hover:bg-accent " +
                  (email === a.email ? "border-primary bg-accent" : "")
                }
              >
                <span className="block font-medium">{a.peran}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.email}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
