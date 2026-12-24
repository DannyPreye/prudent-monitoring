import Link from "next/link";
import { Emblem } from "@/components/emblem";
import { Icon } from "@/components/icons";
import { MoneyMeter, NextMilestone } from "@/components/progress";
import { ReportLine } from "@/components/report-row";
import { Advice, EarlySign, noAdvice, riskWords } from "@/components/risk";
import { countNote, Stack, StackKey } from "@/components/stack";
import { HealthChip } from "@/components/status";
import { Timeline } from "@/components/timeline";
import { TransactionRow } from "@/components/transaction";
import { Card, Empty, Initials, LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { day, daysTo, naira, plural, tonnesText } from "@/lib/format";
import { earlySigns, health } from "@/lib/signals";
import type { Viewer } from "@/server/access";
import { listMarkets, listReports, listRisks, type TransactionSummary } from "@/server/queries";

const sum = (l: TransactionSummary[], k: "principal" | "repaid" | "outstanding") => l.reduce((n, t) => n + t[k], 0);

/** A business opens on what it owes, what it has to put right, and who is looking. */
export async function Business({ viewer, list }: { viewer: Viewer; list: TransactionSummary[] }) {
  const db = getDb(),
    [risks, reports, markets] = await Promise.all([
      listRisks(db, viewer),
      listReports(db, viewer),
      listMarkets(db, viewer, list),
    ]);
  const open = risks.filter((r) => r.status !== "resolved"),
    out = sum(list, "outstanding");
  const live = list.filter((t) => t.outstanding),
    settled = list.filter((t) => !t.outstanding);
  const total = {
    principal: sum(list, "principal"),
    repaid: sum(list, "repaid"),
    repaidPct: (sum(list, "repaid") / sum(list, "principal")) * 100,
  };
  // The next milestone is already at the top of the page.
  const signs = list
    .flatMap((t) =>
      earlySigns(
        t,
        markets.find((m) => m.commodity.id === t.commodityId),
      ),
    )
    .filter((s) => !s.key.startsWith("due:"));
  const backers = [
    ...Map.groupBy(
      list.flatMap((t) => t.investors.map((i) => ({ ...i, t }))),
      (i) => i.investorId,
    ).values(),
  ];
  return (
    <>
      <section className="mb-5 grid gap-x-12 gap-y-7 rounded-[20px] bg-hero p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
        <div>
          <p className="mb-2 font-[590] text-soft">{list[0].owner.name}</p>
          <h1 className="text-[1.25rem] font-[590] tracking-[-0.012em]">
            <span className="figure block pb-1.5 text-[clamp(3rem,2rem+4.4vw,4.75rem)]">{naira(out)}</span>
            {out ? "left to repay" : "left to repay. You have paid back everything"}
          </h1>
        </div>
        <div className="grid gap-5">
          <MoneyMeter t={total} />
          {live.map((t) => (
            <p key={t.id} className="flex items-start gap-2.5">
              <Icon name="calendar" size={18} className="mt-0.5 text-green" />
              <NextMilestone t={t} of={live.length > 1 ? t.title : undefined} />
            </p>
          ))}
          <p className="flex items-start gap-2.5">
            <Icon
              name={open.length ? "alert" : "shield"}
              size={18}
              className={`mt-0.5 ${open.length ? "text-risk" : "text-green"}`}
            />
            {riskWords(open.length)}
          </p>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px] xl:grid-rows-[auto_1fr]">
        <Card title={open.length ? "What to put right" : "Nothing to put right"} flush className="xl:col-start-2">
          {open.length ? (
            <ul className="rows border-t border-line">
              {open.map((a) => (
                <li key={a.id} className="grid gap-3 px-5 py-4 sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3>
                      <Link className="link" href={`/transactions/${a.transactionId}?tab=risks`}>
                        {a.title}
                      </Link>
                    </h3>
                    <HealthChip is={a.severity} />
                  </div>
                  {a.recommendations.length ? (
                    a.recommendations.map((r) => <Advice key={r.id} r={r} />)
                  ) : (
                    <p className="meta">
                      {a.detail} {noAdvice(a)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="check" title="You are inside every agreed limit">
              If that changes, you will see what happened and what to do about it.
            </Empty>
          )}
        </Card>
        <div className="grid gap-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          {live.map((t) => (
            <Card key={t.id}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <Emblem slug={t.commodity.slug} size={48} />
                <div className="min-w-0 flex-1 basis-44">
                  <h2>{t.title}</h2>
                  <p className="meta">
                    {t.ref}, {daysTo(t.endsOn) < 0 ? "ended" : "ends"} {day(t.endsOn)}
                  </p>
                </div>
                <HealthChip is={health(t)} />
              </div>
              <div className="mt-6">
                <Stack goods={t} />
              </div>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                <p>
                  <b>{tonnesText(t.verifiedTonnes ?? 0)} counted</b>{" "}
                  <span className="text-soft">
                    of {tonnesText(t.expectedTonnes)}. {countNote(t)}.
                  </span>
                </p>
                <StackKey goods={t} />
              </div>
              <div className="mt-6 border-t border-line pt-6">
                <Timeline t={t} />
              </div>
              <div className="mt-6">
                <LinkButton href={`/transactions/${t.id}`} second>
                  Open the full record <Icon name="right" size={16} />
                </LinkButton>
              </div>
            </Card>
          ))}
          {settled.length > 0 && (
            <Card title="Paid back in full" flush>
              <div className="rows border-t border-line">
                {settled.map((t) => (
                  <TransactionRow key={t.id} t={t} own />
                ))}
              </div>
            </Card>
          )}
          <Card
            title="Reports about your business"
            flush
            action={
              reports.length > 0 && (
                <Link className="link inline-flex items-center gap-1" href="/reports">
                  All reports <Icon name="right" size={16} />
                </Link>
              )
            }
          >
            {reports.length ? (
              <div className="rows border-t border-line">
                {reports.slice(0, 3).map((r) => (
                  <ReportLine key={r.id} r={r} />
                ))}
              </div>
            ) : (
              <Empty icon="report" title="No reports yet">
                Prudent visits, checks and writes them. You will see each one here once it is published.
              </Empty>
            )}
          </Card>
        </div>
        <div className="grid gap-5 xl:col-start-2">
          {signs.length > 0 && (
            <Card title="Coming up" flush>
              <div className="rows border-t border-line">
                {signs.slice(0, 3).map((s) => (
                  <EarlySign key={s.key} s={s} />
                ))}
              </div>
            </Card>
          )}
          <Card title="Who can see your records" flush>
            <ul className="rows border-t border-line">
              {backers.map((l) => {
                const owed = l.reduce((n, i) => n + (i.endedAt ? 0 : i.outstanding), 0),
                  live = l.filter((i) => !i.endedAt);
                return (
                  <li key={l[0].investorId} className="flex items-start gap-3.5 px-5 py-4 sm:px-6">
                    <Initials name={l[0].name} />
                    <div className="min-w-0">
                      <h3>{l[0].name}</h3>
                      <p className="meta">
                        {live.length ? (
                          <>
                            {plural(live.length, "record")}, under contract{" "}
                            {live.map((i) => i.contractRef).join(" and ")}.{" "}
                            {owed
                              ? "Access cannot be withdrawn while you owe them money."
                              : "Everything is repaid, so Prudent can end this access."}
                          </>
                        ) : (
                          `Access ended ${day(l[0].endedAt!)}.`
                        )}
                      </p>
                    </div>
                  </li>
                );
              })}
              <li className="flex items-start gap-3.5 px-5 py-4 sm:px-6">
                <span className="tile good !size-10" aria-hidden>
                  <Icon name="shield" />
                </span>
                <div>
                  <h3>Prudent</h3>
                  <p className="meta">Collects, checks and publishes your records. You own them.</p>
                </div>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
