import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SKRIP_TEMA } from "@/lib/tema";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SystemERP",
  description:
    "SystemERP — Sistem ERP Terintegrasi untuk UMKM Retail/Distribusi",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={jakarta.variable} suppressHydrationWarning>
      {/* suppressHydrationWarning di <html>: SKRIP_TEMA menambah kelas `dark`
          sebelum hidrasi, jadi atribut class sengaja berbeda dari hasil server. */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: SKRIP_TEMA }} />
      </head>
      {/* suppressHydrationWarning: ekstensi browser menyuntik class (mis. vc-init)
          ke <body> sebelum hidrasi — jangan biarkan React protes di dev (NF-18). */}
      <body className="font-sans antialiased" suppressHydrationWarning>{children}</body>
    </html>
  );
}
