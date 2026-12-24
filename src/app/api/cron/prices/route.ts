import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { refreshMarket } from "@/market/refresh";
import { tellRisks } from "@/server/tell";

export const maxDuration = 60;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET,
    given = Buffer.from(req.headers.get("authorization") ?? ""),
    want = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want))
    return new Response("Not found", { status: 404 });
  await refreshMarket(getDb());
  await tellRisks(getDb());
  return Response.json({ ok: true });
}
