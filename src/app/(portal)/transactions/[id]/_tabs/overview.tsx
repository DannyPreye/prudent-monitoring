import { Icon } from "@/components/icons";
import { confirmedText, isLate, MoneyMeter } from "@/components/progress";
import { ReportLine } from "@/components/report-row";
import { mainAdvice } from "@/components/risk";
import { countNote, Stack, StackKey } from "@/components/stack";
import { TabLink } from "@/components/tabs";
import { Timeline } from "@/components/timeline";
import { Card, Empty, Facts, Notice } from "@/components/ui";
import { shortfallPct } from "@/lib/calc";
import { day, inDays, naira, tonnesText } from "@/lib/format";
import type { Viewer } from "@/server/access";
import type { TransactionDetail } from "@/server/queries";
import { asLine } from "./reports";
import { Readers } from "./readers";

const seeAll = (to: string, label: string) => (
  <TabLink to={to} className="link inline-flex items-center gap-1">
    {label} <Icon name="right" size={16} />
  </TabLink>
);

export function OverviewTab({ t, viewer }: { t: TransactionDetail; viewer: Viewer }) {
  const latest = t.reports.find((r) => r.status === "published"),
    open = t.allAlerts.filter((a) => a.status !== "resolved");
  const short = t.verifiedTonnes == null ? 0 : shortfallPct(t.dueTonnes, t.verifiedTonnes),
    bad = short > t.shortfallThresholdPct,
    client = viewer.role !== "prudent",
    several = t.investors.length > 1,
    paid = t.repayments[0];
  const me = viewer.role === "investee" ? t.owner.name : t.investors.find((i) => i.investorId === viewer.orgId)?.name;
  return (
    <>
      {client &&
        open
          .map((a) => ({ ...a, advice: mainAdvice(a.recommendations, me) }))
          .map((a) => (
            <Notice
              key={a.id}
              tone={a.severity === "watch" ? "wait" : "risk"}
              icon="alert"
              title={a.title}
              action={
                <TabLink to="risks" className="btn second">
                  {a.recommendations.length ? "See the advice" : "See the details"}
                </TabLink>
              }
            >
              {a.advice ? (
                <>
                  <b>{a.advice.owner}:</b> {a.advice.action}
                </>
              ) : (
                "Prudent is preparing a recommendation."
              )}
            </Notice>
          ))}
      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card title="Goods">
          <p>
            <span className="figure text-[2.25rem]">{tonnesText(t.verifiedTonnes ?? 0)}</span>{" "}
            <span className="text-soft">counted of {tonnesText(t.expectedTonnes)} agreed</span>
          </p>
          <p className={`mt-1 mb-6 ${bad ? "font-[590] text-risk" : "text-soft"}`}>{countNote(t)}</p>
          <Stack goods={t} />
          <div className="mt-4">
            <StackKey goods={t} />
          </div>
        </Card>
        <Card title={viewer.role === "investee" ? "What you owe" : "Money"} action={seeAll("money", "Details")}>
          <p>
            <span className="figure text-[2.25rem]">{naira(t.outstanding)}</span>{" "}
            <span className="text-soft">{viewer.role === "investee" ? "left to repay" : "outstanding"}</span>
          </p>
          <div className="mt-6">
            <MoneyMeter t={t} />
          </div>
          <Facts
            className="mt-5 border-t border-line pt-4 text-sm"
            items={[
              several && ["From", t.investors.map((i) => i.name).join(" and ")],
              ["Last repayment", paid ? `${naira(paid.amount)} on ${day(paid.paidOn)}` : "None yet"],
              t.outstanding > 0 && [
                isLate(t) ? "Was due back by" : "Due back by",
                `${day(t.endsOn)}, ${inDays(t.endsOn)}`,
              ],
            ]}
          />
        </Card>
      </div>
      <Card
        title="Timeline"
        note={`${day(t.startsOn)} to ${day(t.endsOn)}, ${confirmedText(t.milestones)}`}
        className="mt-5"
      >
        <Timeline t={t} />
      </Card>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card title="Latest published report" flush action={t.reports.length > 0 && seeAll("reports", "All reports")}>
          {latest ? (
            <div className="border-t border-line">
              <ReportLine r={asLine(t, latest)} />
              <div className="px-5 pb-5 sm:pr-6 sm:pl-[82px]">
                <p className="prose-width line-clamp-3 text-soft">{latest.findings}</p>
              </div>
            </div>
          ) : (
            <Empty icon="report" title="Nothing published yet">
              {client
                ? "Prudent publishes a report after each visit, with the evidence behind it."
                : "Both parties see a report as soon as you publish it."}
            </Empty>
          )}
        </Card>
        <Card>
          <Readers t={t} brief />
        </Card>
      </div>
    </>
  );
}
