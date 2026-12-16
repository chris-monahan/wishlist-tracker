import type { Metadata, Viewport } from "next";
import { Fraunces } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const serif = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-serif", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Wish lists", template: "%s" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#f5f0e6" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={serif.variable}>
      <body>{children}</body>
    </html>
  );
}
