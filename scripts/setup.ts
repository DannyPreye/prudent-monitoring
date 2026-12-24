/** Creates tables, then loads the sample data once. Safe to run again. */
import { hashPassword } from "better-auth/crypto";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { mkdirSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { directPool, getDb, type Db } from "../src/db";
import { seed } from "../src/server/seed";
import { refreshMarket } from "../src/market/refresh";

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  if (!process.env.DATABASE_URL) mkdirSync(process.env.PGLITE_DIR ?? ".data/pg", { recursive: true });
  const db = getDb();
  if (process.env.DATABASE_URL) {
    const pool = directPool();
    try {
      await migratePg(drizzle(pool), { migrationsFolder: "drizzle" });
    } finally {
      await pool.end();
    }
  } else await migrateLite(db as unknown as Parameters<typeof migrateLite>[0], { migrationsFolder: "drizzle" });
  console.log(
    process.env.DATABASE_URL
      ? `Tables ready on ${new URL(process.env.DATABASE_URL).hostname.split(".").slice(-3).join(".")}.`
      : "Tables ready in the embedded database.",
  );
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12)
    throw new Error("Set DEMO_PASSWORD (12 characters or more) in .env.local first.");
  const hash = await hashPassword(password);
  // All or nothing, so a dropped connection cannot leave half the sample data behind.
  console.log(
    (await db.transaction((tx) => seed(tx as unknown as Db, hash)))
      ? "Sample data loaded."
      : "Already set up. Nothing changed.",
  );
  if (!process.env.E2E) {
    await refreshMarket(db);
    console.log("Prices refreshed.");
  }
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
