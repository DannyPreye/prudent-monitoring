import { shortfallPct } from "@/lib/calc";
import { inDays, naira, pct, tonnesText } from "@/lib/format";
import type { TransactionSummary } from "@/server/read";

const width = (n: number) => ({ width: `${Math.max(0, Math.min(100, n))}%` });

/** A bar with its words above it. The bar repeats the words, so screen readers skip it. */
export function Meter({ label, value, full, gap = 0, note, bad }: { label: React.ReactNode; value: React.ReactNode; full: number; gap?: number; note?: React.ReactNode; bad?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-soft">{label}</span>
        <span className="font-[590] tabular-nums">{value}</span>
      </div>
      <div className="meter" aria-hidden>
        {full > 0 && <i style={width(full)} />}
        {gap > 0 && <i className="gap" style={width(gap)} />}
      </div>
      {note && <p className={`mt-1.5 text-sm ${bad ? "font-[570] text-risk" : "text-soft"}`}>{note}</p>}
    </div>
  );
}

type Goods = Pick<TransactionSummary, "expectedTonnes" | "verifiedTonnes" | "dueTonnes" | "shortfallThresholdPct">;
export function GoodsMeter({ t, plain }: { t: Goods; plain?: boolean }) {
  const counted = t.verifiedTonnes ?? 0, total = Math.max(t.expectedTonnes, counted), short = t.verifiedTonnes == null ? 0 : shortfallPct(t.dueTonnes, counted);
  const bad = short > t.shortfallThresholdPct;
  return (
    <Meter label="Goods" value={t.verifiedTonnes == null ? `0 of ${tonnesText(t.expectedTonnes)}` : `${tonnesText(counted)} of ${tonnesText(t.expectedTonnes)}`} full={(counted / total) * 100} gap={t.verifiedTonnes == null ? 0 : (Math.max(0, t.dueTonnes - counted) / total) * 100}
      note={plain ? undefined : t.verifiedTonnes == null ? "Not counted yet" : short ? `${pct(short)} short` : "On plan"} bad={bad} />
  );
}

export function MoneyMeter({ t, note }: { t: { principal: number; repaid: number; repaidPct: number }; note?: React.ReactNode }) {
  return <Meter label="Repaid" value={`${naira(t.repaid)} of ${naira(t.principal)}`} full={t.repaidPct} note={note} />;
}

export function NextMilestone({ t: { milestones, outstanding } }: { t: Pick<TransactionSummary, "milestones" | "outstanding"> }) {
  if (!outstanding) return <span>Repaid in full. Nothing more is due.</span>;
  const next = milestones.find((m) => !m.done), done = milestones.filter((m) => m.done).length;
  return next ? (
    <span>
      Next: <b>{next.title}</b>, {inDays(next.dueOn)}
    </span>
  ) : (
    <span>All {done} milestones confirmed</span>
  );
}
