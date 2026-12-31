import { ThemeManager, ThemeToaster } from "@/components/theme-control";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { PwaRegister } from "@/components/PwaRegister";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Siyer Öğrenci Bilgi Sistemi",
  description: "Siyer Öğrenci Bilgi Sistemi — ders programı, ödevler, notlar ve devam takibi.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} /></head>
      <body className="min-h-full flex flex-col">
        <div className="ambient-glow" />
        <ThemeManager />
        <PwaRegister />
        {children}
        <ThemeToaster />
      </body>
    </html>
  );
}
