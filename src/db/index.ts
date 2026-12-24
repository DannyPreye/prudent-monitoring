import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { PGlite } from "@electric-sql/pglite";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Neon asks for `require`; pg already treats that as `verify-full`, so say so and keep it that way in later versions. */
const strict = (url: string) => url.replace("sslmode=require", "sslmode=verify-full");
/** One connection straight to the database, for migrations. The pooler does not suit them. */
export const directPool = () =>
  new Pool({ connectionString: strict(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL!), max: 1 });

/** Postgres when DATABASE_URL is set; otherwise an embedded Postgres on disk. */
function connect(): Db {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool({ connectionString: strict(url), max: 5 });
    // Neon closes idle connections. Without this, that would crash the process instead of opening a new one.
    pool.on("error", (e) => console.error("Database connection dropped", e.message));
    if (process.env.VERCEL) attachDatabasePool(pool);
    return drizzlePg(pool, { schema }) as unknown as Db;
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is required in production.");
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR ?? ".data/pg"), { schema }) as unknown as Db;
}

const holder = globalThis as unknown as { __prudentDb?: Db };
export const getDb = (): Db => (holder.__prudentDb ??= connect());
