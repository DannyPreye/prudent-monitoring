import { change, shortfallPct } from "./calc";
import { day, daysTo, inDays, money, naira, over, pct, tonnesText } from "./format";

export type Sign = { key: string; title: string; detail: string };
type Trade = {
  id: string;
  endsOn: string;
  outstanding: number;
  expectedTonnes: number;
  verifiedTonnes: number | null;
  dueTonnes: number;
  buyPerTonne: number | null;
  sellPerTonne: number | null;
  shortfallThresholdPct: number;
  priceDropThresholdPct: number;
  commodity: { name: string };
  milestones: { id: string; title: string; dueOn: string; done: boolean }[];
};
type Prices = {
  stale: boolean;
  nairaPerTonne: number | null;
  commodity: { comparable: boolean };
  latest: { perTonne: number; perTonneCurrency: string } | null;
  series: { at: Date; value: number }[];
};
const SOON_DAYS = 14;
const soon = (d: string) => daysTo(d) >= 0 && daysTo(d) <= SOON_DAYS;

/** Signs of trouble that are still inside the agreed limits. Anything past a limit is an alert instead. */
export function earlySigns(t: Trade, m?: Prices | null): Sign[] {
  const signs: Sign[] = [];
  if (!t.outstanding) return signs;
  const short = t.verifiedTonnes == null ? 0 : shortfallPct(t.dueTonnes, t.verifiedTonnes);
  const next = t.milestones.find((x) => !x.done);
  if (soon(t.endsOn))
    signs.push({
      key: `end:${t.id}`,
      title: `${naira(t.outstanding)} is due back ${inDays(t.endsOn)}`,
      detail: `The agreement ends on ${day(t.endsOn)}. Whatever is still owed after that raises an alert.`,
    });
  if (next && soon(next.dueOn)) {
    const left = t.expectedTonnes - (t.verifiedTonnes ?? 0);
    signs.push({
      key: `due:${next.id}`,
      title: `“${next.title}” is due ${inDays(next.dueOn)}`,
      detail:
        t.verifiedTonnes == null
          ? "No count has been published yet."
          : left > 0
            ? `${tonnesText(left)} of the agreed volume is still to be counted.`
            : "The full volume has been counted.",
    });
  }
  if (short > 0 && short <= t.shortfallThresholdPct)
    signs.push({
      key: `short:${t.id}`,
      title: `The last count was ${pct(short)} short`,
      detail: `That is inside the agreed ${pct(t.shortfallThresholdPct)} limit.`,
    });
  if (!m?.latest || m.stale) return signs;

  const moved = change(m.series, 30);
  if (moved && -moved.pct > t.priceDropThresholdPct / 2 && -moved.pct <= t.priceDropThresholdPct)
    signs.push({
      key: `falling:${t.id}`,
      title: `The ${t.commodity.name.toLowerCase()} price is down ${pct(-moved.pct)} ${over(moved)}`,
      detail: `Now ${money(m.latest.perTonne, m.latest.perTonneCurrency)} a tonne. An alert is raised past ${pct(t.priceDropThresholdPct)}.`,
    });
  const now = m.commodity.comparable && m.nairaPerTonne ? Math.round(m.nairaPerTonne * 100) : null;
  if (now && t.buyPerTonne && now < t.buyPerTonne)
    signs.push({
      key: `loss:${t.id}`,
      title: `The ${t.commodity.name.toLowerCase()} price is below what the goods cost`,
      detail: `${naira(now)} a tonne on the market, against ${naira(t.buyPerTonne)} paid.`,
    });
  else if (now && t.sellPerTonne && now < t.sellPerTonne)
    signs.push({
      key: `plan:${t.id}`,
      title: `The ${t.commodity.name.toLowerCase()} price is ${pct(shortfallPct(t.sellPerTonne, now))} below plan`,
      detail: `${naira(now)} a tonne on the market, against ${naira(t.sellPerTonne)} planned.`,
    });
  return signs;
}

const HEAVY_PCT = 60;
/** One business holding most of the money is a risk of its own. */
export function concentration(list: { id: string; outstanding: number; owner: { name: string } }[]): Sign | null {
  const total = list.reduce((n, t) => n + t.outstanding, 0);
  if (list.length < 2 || !total) return null;
  const held = new Map<string, number>();
  for (const t of list) held.set(t.owner.name, (held.get(t.owner.name) ?? 0) + t.outstanding);
  const [name, most] = [...held].sort((a, b) => b[1] - a[1])[0];
  const share = (most / total) * 100;
  return share > HEAVY_PCT
    ? {
        key: "concentration",
        title: `${pct(Math.round(share))} of your outstanding capital is with ${name}`,
        detail: `${naira(most)} of ${naira(total)}. A problem there would affect most of your money.`,
      }
    : null;
}

export type Health = "critical" | "high" | "watch" | "repaid" | "uncounted" | "ok";
/** One word for where a transaction stands. */
export function health(t: {
  alerts: { severity: "watch" | "high" | "critical" }[];
  outstanding: number;
  verifiedTonnes: number | null;
}): Health {
  for (const s of ["critical", "high", "watch"] as const) if (t.alerts.some((a) => a.severity === s)) return s;
  return !t.outstanding ? "repaid" : t.verifiedTonnes == null ? "uncounted" : "ok";
}
