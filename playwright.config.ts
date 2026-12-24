import { defineConfig } from "@playwright/test";
try {
  process.loadEnvFile(".env.local");
} catch {}
/** Never uses DATABASE_URL. E2E_DATABASE_URL can point at a throwaway Neon branch. Runs against a production build with its own throwaway database. E2E_BROWSER can point at a browser you already have. */
const port = process.env.E2E_PORT ?? "3211";
/** A database in another region answers slowly from a laptop. */
const far = !!process.env.E2E_DATABASE_URL;
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: far ? 240_000 : 60_000,
  expect: { timeout: far ? 25_000 : 5_000 },
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    ...(process.env.E2E_BROWSER ? { launchOptions: { executablePath: process.env.E2E_BROWSER } } : {}),
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `pnpm run setup && pnpm exec next start -p ${port}`,
    url: `http://localhost:${port}/login`,
    timeout: 180_000,
    env: {
      E2E: "1",
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
      DATABASE_URL_UNPOOLED: process.env.E2E_DATABASE_URL_UNPOOLED ?? "",
      PGLITE_DIR: `.data-e2e/${port}-${Date.now()}`,
      EMAIL_OUTBOX: `.data-e2e/${port}.jsonl`,
      RESEND_API_KEY: "",
      BETTER_AUTH_URL: `http://localhost:${port}`,
    },
  },
});
