import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sahibinden Instagram Oluşturucu",
  description: "sahibinden.com ilanlarından Instagram post ve story videosu oluşturan Chrome eklentisi.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
