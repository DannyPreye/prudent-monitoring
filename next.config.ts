import type { NextConfig } from "next";

const headers = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];
const nextConfig: NextConfig = {
  // Lets a second build be made and tested while the first one is running.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Every page depends on who is signed in, so nothing is prerendered or shared between users.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  headers: async () => [
    { source: "/:path*", headers },
    ...["/join/:token", "/verify/:token"].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "no-store" },
      ],
    })),
  ],
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};
export default nextConfig;
