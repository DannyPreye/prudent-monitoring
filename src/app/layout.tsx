import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Prudent Monitoring", template: "%s · Prudent Monitoring" },
  description: "Independent monitoring of financed trade: what was agreed, what was counted, what is missing.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: "#0c2b20" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
