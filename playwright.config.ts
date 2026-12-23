import { defineConfig } from "@playwright/test";
try { process.loadEnvFile(".env.local"); } catch {}
/** Runs against a production build with its own throwaway database. E2E_BROWSER can point at a browser you already have. */
const port = process.env.E2E_PORT ?? "3211";
export default defineConfig({
  testDir: "e2e", workers: 1, timeout: 60_000, reporter: "list",
  use: { baseURL: `http://localhost:${port}`, ...(process.env.E2E_BROWSER ? { launchOptions: { executablePath: process.env.E2E_BROWSER } } : {}), screenshot: "only-on-failure" },
  webServer: { command: `pnpm run setup && pnpm exec next start -p ${port}`, url: `http://localhost:${port}/login`, timeout: 90_000,
    env: { E2E: "1", DATABASE_URL: "", PGLITE_DIR: `.data-e2e/${port}-${Date.now()}`, EMAIL_OUTBOX: `.data-e2e/${port}.jsonl`, RESEND_API_KEY: "", BETTER_AUTH_URL: `http://localhost:${port}` } },
});
