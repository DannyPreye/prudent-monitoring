import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Postgres when DATABASE_URL is set; otherwise an embedded Postgres on disk. */
function connect(): Db {
  const url = process.env.DATABASE_URL;
  if (url) return drizzlePg(new Pool({ connectionString: url, max: 5 }), { schema }) as unknown as Db;
  if (process.env.VERCEL) throw new Error("DATABASE_URL is required in production.");
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR ?? ".data/pg"), { schema }) as unknown as Db;
}

const holder = globalThis as unknown as { __prudentDb?: Db };
export const getDb = (): Db => (holder.__prudentDb ??= connect());
