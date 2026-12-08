import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IVerify | Offline Authentication & OCRA Transaction Signing — Boraine Tech",
  description:
    "Boraine Tech Proof-of-Concept for African Bank Digital & Cyber Risk: Offline RFC 6238 TOTP and Payload-Bound OCRA transaction signing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
