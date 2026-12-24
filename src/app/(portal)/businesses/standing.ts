import type { TransactionSummary } from "@/server/read";

/** What a business owes, or is owed, across every transaction it is part of. */
export function standing(o: { id: string; kind: "investor" | "investee" }, all: TransactionSummary[]) {
  if (o.kind === "investee") {
    const mine = all.filter((t) => t.ownerId === o.id);
    return { mine, deals: mine.length, outstanding: mine.reduce((n, t) => n + t.outstanding, 0) };
  }
  const mine = all.filter((t) => t.investors.some((i) => i.investorId === o.id));
  return {
    mine,
    deals: mine.length,
    outstanding: mine
      .flatMap((t) => t.investors)
      .filter((i) => i.investorId === o.id)
      .reduce((n, i) => n + i.outstanding, 0),
  };
}
