import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin", "latin-ext"], axes: ["wdth"] });
export const metadata: Metadata = { title: { default: "Prudent Monitoring", template: "%s · Prudent Monitoring" }, description: "Independent monitoring of financed trade: what was agreed, what was counted, what is missing.", robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={archivo.variable}><body>{children}</body></html>;
}
