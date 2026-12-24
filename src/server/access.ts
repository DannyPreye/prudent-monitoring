import { and, eq, exists, isNull, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { getDb, type Db } from "@/db";
import { mandates, transactions } from "@/db/schema";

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

/**
 * An alert or a recommendation can concern one investor, such as a late repayment on their contract. Another investor on
 * the same transaction is never told about it. The first is for queries, the second for a row already in hand.
 */
export const meantFor = (viewer: Viewer, investorId: AnyPgColumn) =>
  viewer.role === "investor" ? or(isNull(investorId), eq(investorId, viewer.orgId!)) : undefined;
export const isMeantFor = (viewer: Viewer, investorId: string | null) =>
  viewer.role !== "investor" || !investorId || investorId === viewer.orgId;

export function assertAdmin(viewer: Viewer) {
  if (viewer.role !== "prudent" || !viewer.isAdmin) throw new NotAllowed("Only a Prudent admin can manage accounts.");
}

export function assertPrudent(viewer: Viewer) {
  if (viewer.role !== "prudent") throw new NotAllowed("Only Prudent can do this.");
}
