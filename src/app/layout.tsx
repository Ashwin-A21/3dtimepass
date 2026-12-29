import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const display = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--display" });
const text = Instrument_Sans({ subsets: ["latin"], variable: "--text" });

export const metadata: Metadata = {
  title: "Aether",
  description: "An exhibition in six rooms, sculpted in Blender and walked through in the browser.",
};
export const viewport: Viewport = { themeColor: "#F5F2EB" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
