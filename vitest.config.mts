import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { setupFiles: ["tests/setup.ts"], include: ["tests/**/*.test.ts"], testTimeout: 40_000, hookTimeout: 40_000 },
});
