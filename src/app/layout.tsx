import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Prudent Monitoring", template: "%s · Prudent Monitoring" }, description: "Independent monitoring of financed trade: what was agreed, what was counted, what is missing.", robots: { index: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
