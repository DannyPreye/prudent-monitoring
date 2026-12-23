import { defineConfig } from "@playwright/test";
try { process.loadEnvFile(".env.local"); } catch {}
/** Runs against a production build with its own throwaway database. E2E_BROWSER can point at a browser you already have. */
export default defineConfig({
  testDir: "e2e", workers: 1, timeout: 60_000, reporter: "list",
  use: { baseURL: "http://localhost:3211", ...(process.env.E2E_BROWSER ? { launchOptions: { executablePath: process.env.E2E_BROWSER } } : {}), screenshot: "only-on-failure" },
  webServer: { command: "pnpm run setup && pnpm exec next start -p 3211", url: "http://localhost:3211/login", timeout: 90_000,
    env: { E2E: "1", DATABASE_URL: "", PGLITE_DIR: `.data-e2e/${Date.now()}`, BETTER_AUTH_URL: "http://localhost:3211", SHOW_DEMO_LOGINS: "1" } },
});
