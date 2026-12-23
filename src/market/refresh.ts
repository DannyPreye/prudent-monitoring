import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import { auditLog, commodities, feedRuns, fxRates, pricePoints } from "@/db/schema";
import { toPerTonne } from "@/lib/calc";
import { assertPrudent, Refused, type Viewer } from "@/server/access";
import { assessAll } from "@/server/services";
import { today } from "@/lib/format";
import { feeds, fetchFx, type Quote } from "./feeds";

async function store(db: Db, quotes: Quote[]) {
  if (!quotes.length) return 0;
  const ids = new Map((await db.select().from(commodities)).map((c) => [c.slug, c.id]));
  const rows = quotes.filter((q) => ids.has(q.slug)).map((q) => {
    const cents = q.currency === "USX";
    return { commodityId: ids.get(q.slug)!, source: q.source, sourceUrl: q.sourceUrl, method: "api" as const, price: q.price, currency: q.currency, unit: q.unit,
      // One price per source per day; a later check the same day replaces it.
      asOf: new Date(q.asOf.toISOString().slice(0, 10)), perTonne: toPerTonne(cents ? q.price / 100 : q.price, q.unit, q.slug), perTonneCurrency: (q.currency === "NGN" ? "NGN" : "USD") as "NGN" | "USD" };
  });
  await db.insert(pricePoints).values(rows).onConflictDoUpdate({ target: [pricePoints.commodityId, pricePoints.source, pricePoints.asOf], set: { price: sql`excluded.price`, perTonne: sql`excluded.per_tonne`, fetchedAt: new Date() } });
  return rows.length;
}

/** One failing source never blocks the others, and never wipes the last good price. */
export async function refreshMarket(db: Db) {
  const note = (source: string, ok: boolean, message: string) =>
    db.insert(feedRuns).values({ source, ok, message, ranAt: new Date() }).onConflictDoUpdate({ target: feedRuns.source, set: { ok, message, ranAt: new Date() } });
  const jobs = feeds.map((f) => ({ f, run: f.needs && !process.env[f.needs] ? null : f.fetch() }));
  const fx = fetchFx();
  await Promise.allSettled([...jobs.map((j) => j.run), fx]);
  for (const { f, run } of jobs) {
    if (!run) { await note(f.source, false, "Not connected: no API key set"); continue; }
    try {
      const n = await store(db, await run);
      await note(f.source, n > 0, n ? "Working" : "Answered, but had no price we use");
    } catch (e) {
      console.error(`[prices] ${f.source}`, e);
      await note(f.source, false, e instanceof z.ZodError ? "Answered in an unexpected format" : e instanceof Error && e.message.startsWith("Answered") ? e.message : "Could not be reached");
    }
  }
  try {
    const r = await fx;
    await db.insert(fxRates).values({ pair: "USDNGN", source: "open.er-api.com", ...r }).onConflictDoNothing();
    await note("ExchangeRate-API", true, "Working");
  } catch { await note("ExchangeRate-API", false, "Could not be reached"); }
  await assessAll(db);
}

const manualInput = z.object({
  commodityId: z.uuid(), price: z.coerce.number({ error: "Price must be a number." }).positive("Price must be more than zero."),
  currency: z.enum(["NGN", "USD"]), unit: z.enum(["kg", "tonne"]),
  source: z.string().trim().min(1, "Name the source.").max(80), sourceUrl: z.url({ protocol: /^https?$/, error: "Paste the full link to the source." }),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Add the date of the price.").refine((d) => d <= today(), "The price date is in the future."),
});
export async function recordPrice(db: Db, v: Viewer, raw: unknown) {
  assertPrudent(v);
  const i = manualInput.parse(raw);
  const [c] = await db.select().from(commodities).where(eq(commodities.id, i.commodityId));
  if (!c) throw new Refused("Choose a commodity.");
  const row = { commodityId: c.id, source: i.source, sourceUrl: i.sourceUrl, method: "manual" as const, price: i.price, currency: i.currency, unit: i.unit, perTonne: toPerTonne(i.price, i.unit, c.slug), perTonneCurrency: i.currency, asOf: new Date(i.asOf) };
  await db.insert(pricePoints).values(row).onConflictDoUpdate({ target: [pricePoints.commodityId, pricePoints.source, pricePoints.asOf], set: { ...row, fetchedAt: new Date() } });
  await db.insert(auditLog).values({ actorId: v.userId, action: "price.entered", summary: `Entered a ${c.name} price from ${i.source}`, internal: true, data: { price: i.price, currency: i.currency, unit: i.unit, asOf: i.asOf } });
  await assessAll(db);
}
