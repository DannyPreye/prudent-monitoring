import Link from "next/link";
import { day, inDays, plural, today, when } from "@/lib/format";
import type { Sign } from "@/lib/signals";
import { resolveAlert } from "@/server/actions";
import type { RiskRow, TransactionSummary } from "@/server/read";
import { DrawerButton } from "./drawer";
import { ActionForm } from "./form";
import { RecommendForm } from "./forms";
import { Icon } from "./icons";
import { HealthChip, toneOf } from "./status";
import { Chip, Tile } from "./ui";

type Alert = Omit<RiskRow, "transactionId" | "ref" | "transaction" | "owner" | "commodity" | "slug"> &
  Partial<Pick<RiskRow, "transactionId" | "transaction" | "owner">>;
type Rec = RiskRow["recommendations"][number];

/** Who can be asked to act. A risk on one contract never involves another investor. */
export const whoCanAct = (t: Pick<TransactionSummary, "owner" | "investors">, a: { investorId: string | null }) => [
  t.owner.name,
  ...t.investors.filter((i) => !i.endedAt && (!a.investorId || a.investorId === i.investorId)).map((i) => i.name),
];

/** The advice that matters most to a reader: their own part, then the other party's, then Prudent's. */
export const mainAdvice = (recs: Rec[], reader?: string) =>
  recs.findLast((r) => r.owner === reader) ?? recs.findLast((r) => r.owner !== "Prudent") ?? recs.at(-1);
/** What to say when there is no advice to read. If Prudent has already acted, it asked someone this reader cannot see. */
export const noAdvice = (a: { status: string }) =>
  a.status === "mitigating" ? "Prudent is acting on it." : "Prudent is preparing a recommendation.";
/** Who has to act on it, in words. */
export function whoActs(recs: Rec[], reader?: string) {
  const asked = [...new Set(recs.map((r) => r.owner))]
    .filter((o) => o !== "Prudent")
    .map((o) => (o === reader ? "you" : o));
  return asked.length ? `Prudent has asked ${asked.join(" and ")} to act.` : "Prudent is acting on it.";
}

export function Advice({ r, closed }: { r: Rec; closed?: boolean }) {
  const late = !closed && r.dueOn && r.dueOn < today();
  return (
    <div className="flex gap-3 rounded-xl bg-amber-wash/70 p-3.5">
      <Icon name="advice" size={18} className="mt-0.5 text-amber" />
      <div className="min-w-0">
        <p className="[overflow-wrap:anywhere]">
          <b>{r.owner}:</b> {r.action}
        </p>
        <p className="meta mt-0.5">
          Recommended by Prudent on {day(r.createdAt)}
          {r.dueOn && (
            <>
              .{" "}
              <span className={late ? "font-[590] text-risk" : ""}>
                To do by {day(r.dueOn)}
                {!closed && ` (${late ? `${inDays(r.dueOn)}, overdue` : inDays(r.dueOn)})`}
              </span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/** One risk: what happened, how bad it is, and what to do about it. */
export function RiskItem({
  a,
  staff,
  parties = [],
  linked,
}: {
  a: Alert;
  staff: boolean;
  /** Who can be asked to act. */ parties?: string[];
  /** Names the transaction, for lists that mix several. */ linked?: boolean;
}) {
  const closed = a.status === "resolved";
  return (
    <article className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 px-5 py-5 sm:gap-x-4 sm:px-6">
      <Tile icon={closed ? "check" : "alert"} tone={closed ? "good" : toneOf(a.severity)} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <h3 className="text-[1.0625rem]">{a.title}</h3>
          {closed ? <Chip>Closed</Chip> : <HealthChip is={a.severity} />}
        </div>
        {linked && a.transactionId && (
          <p className="mt-0.5">
            <Link className="link" href={`/transactions/${a.transactionId}?tab=risks`}>
              {a.owner}, {a.transaction}
            </Link>
          </p>
        )}
      </div>
      {/* On a phone this runs under the icon too, so the lines stay long enough to read. */}
      <div className="min-w-0 max-sm:col-span-2 max-sm:mt-1.5 sm:col-start-2">
        <p className="prose-width mt-1.5">{a.detail}</p>
        <p className="meta mt-1.5">
          {a.kind === "manual" ? "Raised by Prudent" : "Raised automatically"}, {when(a.raisedAt)}
          {closed && a.resolvedAt ? `. Closed ${day(a.resolvedAt)}` : ""}
        </p>
        {a.recommendations.length > 0 && (
          <div className="mt-4 grid gap-2">
            {a.recommendations.map((r) => (
              <Advice key={r.id} r={r} closed={closed} />
            ))}
          </div>
        )}
        {!closed && !a.recommendations.length && !staff && (
          <p className="meta mt-3 flex items-center gap-2">
            <Icon name="clock" size={16} />
            {noAdvice(a)}
          </p>
        )}
        {staff && !closed && (
          <div className="mt-4 flex flex-wrap gap-2.5">
            <DrawerButton
              label={a.recommendations.length ? "Add a recommendation" : "Recommend an action"}
              icon="advice"
              look={a.recommendations.length ? "second small" : "small"}
              title="Recommend an action"
              intro={<>For “{a.title}”. Both parties see it as soon as you share it.</>}
              opensOn={{ do: "recommend", alert: a.id }}
            >
              <RecommendForm alertId={a.id} parties={parties} />
            </DrawerButton>
            <DrawerButton
              label="Close alert"
              look="second small"
              title="Close this alert?"
              intro={
                <>
                  “{a.title}” leaves the list of open risks. It stays in the history, and it comes back by itself if
                  things get worse.
                </>
              }
            >
              <ActionForm action={resolveAlert} submit="Yes, close it">
                <input type="hidden" name="id" value={a.id} />
              </ActionForm>
            </DrawerButton>
          </div>
        )}
      </div>
    </article>
  );
}

/** Something to keep an eye on. It is still inside the agreed limits, so nobody has to act yet. */
export function EarlySign({ s, about }: { s: Sign; about?: { href: string; label: string } }) {
  return (
    <div className="flex gap-4 px-5 py-4 sm:px-6">
      <Tile icon="eye" tone="wait" />
      <div className="min-w-0">
        <h3>{s.title}</h3>
        <p className="text-soft">{s.detail}</p>
        {about && (
          <p className="mt-0.5">
            <Link className="link" href={about.href}>
              {about.label}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export const riskWords = (n: number) =>
  n
    ? `${plural(n, "risk")} ${n === 1 ? "is" : "are"} outside the agreed limits`
    : "Nothing is outside the agreed limits";
