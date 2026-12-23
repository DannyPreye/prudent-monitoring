import { shortfallPct } from "@/lib/calc";
import { dayShort, naira, pct, plural, today, tonnesText } from "@/lib/format";
import type { TransactionSummary } from "@/server/read";

const w = (n: number) => ({ width: `${Math.max(0, Math.min(100, n))}%` });

export function Logo() {
  return <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden><rect x="1" y="1" width="28" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" /><rect x="1" y="1" width="19" height="14" fill="#3fbf8f" /><path d="M20 1v14M22 14l6-12M26 14l3-6" stroke="#ffd338" strokeWidth="1.5" /></svg>;
}

/** The product's one idea: the box is what was agreed, solid is what we counted, hatching is what is missing. */
export function Measure({ label, value, total, solid, due, foot, bad, big }: { label: string; value: string; total: number; solid: number; due?: number; foot?: string; bad?: boolean; big?: boolean }) {
  const gap = Math.max(0, (due ?? 0) - solid);
  return (
    <div className={`measure${big ? " big" : ""}`}>
      <div className="label"><b>{label}</b><span>{value}</span></div>
      <div className="bar" aria-hidden><i className="solid" style={w((solid / total) * 100)} />{gap > 0 && <i className="gap" style={w((gap / total) * 100)} />}</div>
      {foot && <p className={`foot${bad ? " bad" : ""}`}>{foot}</p>}
    </div>
  );
}

type T = Pick<TransactionSummary, "expectedTonnes" | "verifiedTonnes" | "dueTonnes" | "countedOn" | "shortfallThresholdPct">;
export function VolumeMeasure({ t, big }: { t: T; big?: boolean }) {
  if (t.verifiedTonnes == null) return <Measure big={big} label="Goods counted" value={`0 of ${tonnesText(t.expectedTonnes)}`} total={1} solid={0} foot="No published count yet" />;
  const short = shortfallPct(t.dueTonnes, t.verifiedTonnes), bad = short > t.shortfallThresholdPct;
  return <Measure big={big} label="Goods counted" value={`${tonnesText(t.verifiedTonnes)} of ${tonnesText(t.expectedTonnes)}`} total={Math.max(t.expectedTonnes, t.verifiedTonnes)} solid={t.verifiedTonnes} due={t.dueTonnes} bad={bad}
    foot={short ? `${pct(short)} short of what was due on ${dayShort(t.countedOn!)}` : `As planned on ${dayShort(t.countedOn!)}`} />;
}
export function MoneyMeasure({ t, big, owes }: { t: { principal: number; repaid: number; outstanding: number }; big?: boolean; owes?: boolean }) {
  return <Measure big={big} label="Principal repaid" value={`${naira(t.repaid)} of ${naira(t.principal)}`} total={t.principal} solid={t.repaid} foot={t.outstanding ? `${naira(t.outstanding)} ${owes ? "still to repay" : "still outstanding"}` : "Fully repaid"} />;
}
export function StepsMeasure({ milestones, big }: { milestones: TransactionSummary["milestones"]; big?: boolean }) {
  const done = milestones.filter((m) => m.done).length, late = milestones.filter((m) => !m.done && m.dueOn < today()), next = milestones.find((m) => !m.done);
  return (
    <div className={`measure${big ? " big" : ""}`}>
      <div className="label"><b>Milestones met</b><span>{done} of {milestones.length}</span></div>
      <div className="steps" aria-hidden>{milestones.map((m) => <i key={m.id} className={m.done ? "solid" : m.dueOn < today() ? "gap" : ""} />)}</div>
      <p className={`foot${late.length ? " bad" : ""}`}>{late.length ? `${plural(late.length, "milestone")} overdue` : next ? `Next: ${next.title}, ${dayShort(next.dueOn)}` : "All confirmed"}</p>
    </div>
  );
}
export function Key() {
  return <div className="key"><span><i style={{ background: "var(--verified)" }} />Confirmed by Prudent</span><span><i style={{ background: "var(--hatch)" }} />Due but missing</span><span><i />Agreed, not due yet</span></div>;
}

const REPORT = { draft: ["draft", "Draft"], verified: ["checked", "Verified, not published"], published: ["done", "Published"], superseded: ["old", "Replaced"] } as const;
export const ReportTag = ({ status }: { status: keyof typeof REPORT }) => <span className={`tag ${REPORT[status][0]}`}>{REPORT[status][1]}</span>;
const SEV = { watch: ["watch", "Watch"], high: ["risk", "High risk"], critical: ["risk", "Critical risk"] } as const;
export const SeverityTag = ({ severity }: { severity: keyof typeof SEV }) => <span className={`tag ${SEV[severity][0]}`}>{SEV[severity][1]}</span>;
