import { and, eq, exists, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import { alerts, mandates, transactions } from "@/db/schema";

export type Viewer = {
  userId: string;
  name: string;
  role: "prudent" | "investor" | "investee";
  orgId: string | null;
  isAdmin?: boolean;
};

export class NotAllowed extends Error {}
/** Shown to the user as-is. */
export class Refused extends Error {}

/**
 * The single rule for who may see a transaction. Every client-facing read goes through it.
 * Prudent: all. Investee: records they own. Investor: records under a mandate that is still in force.
 */
export function visibleTo(viewer: Viewer, db: Db = getDb()): SQL {
  if (viewer.role === "prudent") return sql`true`;
  if (!viewer.orgId) return sql`false`;
  if (viewer.role === "investee") return eq(transactions.ownerId, viewer.orgId);
  return exists(
    db
      .select({ one: sql`1` })
      .from(mandates)
      .where(
        and(
          eq(mandates.transactionId, transactions.id),
          eq(mandates.investorId, viewer.orgId),
          isNull(mandates.endedAt),
        ),
      ),
  );
}

/** Some alerts concern one investor's contract. Another investor on the same transaction is never told about them. */
export const alertsFor = (viewer: Viewer) =>
  viewer.role === "investor" ? or(isNull(alerts.investorId), eq(alerts.investorId, viewer.orgId!)) : undefined;

export function assertAdmin(viewer: Viewer) {
  if (viewer.role !== "prudent" || !viewer.isAdmin) throw new NotAllowed("Only a Prudent admin can manage accounts.");
}

export function assertPrudent(viewer: Viewer) {
  if (viewer.role !== "prudent") throw new NotAllowed("Only Prudent can do this.");
}
