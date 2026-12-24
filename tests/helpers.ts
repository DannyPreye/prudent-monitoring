import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import type { Viewer } from "@/server/access";
import { seed } from "@/server/seed";

/** A real Postgres in memory, loaded with the brief's sample data. */
export async function world() {
  const lite = drizzle(new PGlite(), { schema: s });
  await migrate(lite, { migrationsFolder: "drizzle" });
  const db = lite as unknown as Db;
  await seed(db, "not-a-real-hash");
  const viewer = async (email: string): Promise<Viewer> => {
    const [u] = await db.select().from(s.user).where(eq(s.user.email, email));
    return { userId: u.id, name: u.name, role: u.role!, orgId: u.orgId, isAdmin: u.isAdmin };
  };
  return {
    db,
    desk: await viewer("desk@prudent.example"),
    a: await viewer("team@investor-a.example"),
    b: await viewer("team@investor-b.example"),
    alpha: await viewer("office@alpha.example"),
    horizon: await viewer("office@horizon.example"),
  };
}
