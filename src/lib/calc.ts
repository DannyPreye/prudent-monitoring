/** Every figure in the product comes from these functions. No I/O here. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

export function position(principal: number, repaid: number) {
  return {
    principal,
    repaid,
    outstanding: principal - repaid,
    repaidPct: principal ? round2((repaid / principal) * 100) : 0,
  };
}

export function shortfallPct(expected: number, verified: number) {
  return expected > 0 ? round2(Math.max(0, ((expected - verified) / expected) * 100)) : 0;
}

export type Severity = "watch" | "high" | "critical";
/** Severity grows with how far past the agreed limit we are. */
export function severityFor(measuredPct: number, thresholdPct: number): Severity {
  if (measuredPct >= thresholdPct * 3) return "critical";
  if (measuredPct >= thresholdPct * 1.5) return "high";
  return "watch";
}

/** A deviation is material once it is over the agreed limit, not at it. */
export function procurementRisk(expected: number, verified: number, thresholdPct: number) {
  const pct = shortfallPct(expected, verified);
  return pct > thresholdPct ? { pct, severity: severityFor(pct, thresholdPct) } : null;
}

export function priceRisk(before: number, now: number, thresholdPct: number) {
  const pct = shortfallPct(before, now);
  return pct > thresholdPct ? { pct, severity: severityFor(pct, thresholdPct) } : null;
}

/** Money is late from the day after it was due, and critical once that was more than 30 days ago. */
export function repaymentRisk(daysLate: number): Severity | null {
  return daysLate < 1 ? null : daysLate > 30 ? "critical" : "high";
}

/** Margin in kobo per tonne and as a share of the selling price. */
export function margin(buy: number, sell: number) {
  return { perTonne: sell - buy, pct: sell ? round2(((sell - buy) / sell) * 100) : 0 };
}

/**
 * How far a price moved over the last `days`, in percent. Null when there is no earlier price to compare.
 * `since` is set while the source has given prices for less time than that, so nobody reads it as the whole period.
 */
export function change(series: { at: Date; value: number }[], days: number) {
  const last = series.at(-1);
  if (!last) return null;
  const start = last.at.getTime() - days * 86_400_000,
    first = series.find((p) => p.at.getTime() >= start)!;
  if (first === last) return null;
  return {
    pct: round2(((last.value - first.value) / first.value) * 100),
    days,
    since: series[0].at.getTime() > start ? first.at : null,
  };
}

/** What the market means for goods already bought. Prices are kobo per tonne. */
export function priceExposure(tonnes: number, buy: number, market: number) {
  return {
    value: Math.round(market * tonnes),
    profit: Math.round((market - buy) * tonnes),
    /** How far the price can fall before a sale only covers what the goods cost. */
    cushionPct: round2(((market - buy) / market) * 100),
    tenPctFall: Math.round(market * 0.1 * tonnes),
  };
}

const KG_PER_BUSHEL: Record<string, number> = { soybeans: 27.2155 };
export function toPerTonne(price: number, unit: string, slug: string) {
  const u = unit.toLowerCase();
  if (/bushel|^bu$/.test(u)) {
    const kg = KG_PER_BUSHEL[slug];
    if (!kg) throw new Error(`No bushel weight for ${slug}`);
    return (price * 1000) / kg;
  }
  if (/kg|kilogram/.test(u)) return price * 1000;
  if (/tonne|metric ton|metric_ton|^mt$|^t$/.test(u)) return price;
  throw new Error(`Unknown unit: ${unit}`);
}

export const isStale = (asOf: Date, now: Date, days: number) => now.getTime() - asOf.getTime() > days * 86_400_000;
