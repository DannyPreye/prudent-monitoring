/** Creates tables, then loads the sample data once. Safe to run again. */
import { hashPassword } from "better-auth/crypto";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { mkdirSync } from "node:fs";
import { getDb } from "../src/db";
import { seed } from "../src/server/seed";
import { refreshMarket } from "../src/market/refresh";

async function main() {
  try { process.loadEnvFile(".env.local"); } catch {}
  if (!process.env.DATABASE_URL) mkdirSync(process.env.PGLITE_DIR ?? ".data/pg", { recursive: true });
  const db = getDb();
  const migrate = (process.env.DATABASE_URL ? migratePg : migrateLite) as unknown as (d: unknown, o: { migrationsFolder: string }) => Promise<void>;
  await migrate(db, { migrationsFolder: "drizzle" });
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12) throw new Error("Set DEMO_PASSWORD (12 characters or more) in .env.local first.");
  console.log((await seed(db, await hashPassword(password))) ? "Sample data loaded." : "Already set up. Nothing changed.");
  if (!process.env.E2E) { await refreshMarket(db); console.log("Prices refreshed."); }
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
