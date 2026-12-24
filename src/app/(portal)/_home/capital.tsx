import Link from "next/link";
import { hueOf } from "@/components/emblem";
import { Icon } from "@/components/icons";
import { NoPrice, PriceNow } from "@/components/price";
import { ReportLine } from "@/components/report-row";
import { EarlySign, whoActs } from "@/components/risk";
import { MoneySplit } from "@/components/split";
import { TransactionCard } from "@/components/transaction";
import { Card, Empty, LinkButton, Notice } from "@/components/ui";
import { getDb } from "@/db";
import { naira, plural } from "@/lib/format";
import { concentration, earlySigns } from "@/lib/signals";
import type { Viewer } from "@/server/access";
import { listMarkets, listReports, listRisks, type TransactionSummary } from "@/server/queries";

const sum = (l: TransactionSummary[], k: "principal" | "repaid" | "outstanding") => l.reduce((n, t) => n + t[k], 0);
const more = (href: string, label: string) => (
  <Link className="link inline-flex items-center gap-1" href={href}>
    {label} <Icon name="right" size={16} />
  </Link>
);

/** An investor opens on one question: where is my money, and is any of it in trouble? */
export async function Capital({ viewer, list }: { viewer: Viewer; list: TransactionSummary[] }) {
  const db = getDb(),
    [risks, reports, markets] = await Promise.all([
      listRisks(db, viewer),
      listReports(db, viewer),
      listMarkets(db, viewer, list),
    ]);
  const open = risks.filter((r) => r.status !== "resolved"),
    out = sum(list, "outstanding"),
    back = sum(list, "repaid"),
    heavy = concentration(list);
  const signs = [
    ...(heavy ? [{ s: heavy, about: undefined }] : []),
    ...list.flatMap((t) =>
      earlySigns(
        t,
        markets.find((m) => m.commodity.id === t.commodityId),
      ).map((s) => ({
        s,
        about: { href: `/transactions/${t.id}`, label: `${t.owner.name}, ${t.commodity.name.toLowerCase()}` },
      })),
    ),
  ];
  const parts = [
    ...[...list]
      .sort((a, b) => b.outstanding - a.outstanding)
      .map((t) => ({
        key: t.id,
        label: t.owner.name,
        sub: t.commodity.name,
        amount: t.outstanding,
        hue: hueOf(t.commodity.slug),
        href: `/transactions/${t.id}`,
      })),
    { key: "back", label: "Back with you", amount: back, hue: "var(--color-ink)" },
  ];
  const alone = list.length === 1,
    // Two or four cards fill rows of two. Any other number leaves less empty space in rows of three.
    inPairs = list.length === 2 || list.length === 4,
    me = list[0].investors[0].name;
  const prices = (
    <Card title="Market prices" flush action={more("/market", "All prices")}>
      <div className="rows border-t border-line">
        {markets.map((m) => (
          <div key={m.commodity.id} className="px-5 py-4 sm:px-6">
            <h3 className="mb-1 flex items-center gap-2 text-soft">
              <i className="size-2.5 rounded-full" style={{ background: hueOf(m.commodity.slug) }} aria-hidden />
              {m.commodity.name}
            </h3>
            {m.latest ? <PriceNow m={m} small /> : <NoPrice />}
          </div>
        ))}
      </div>
    </Card>
  );
  return (
    <>
      <section className="mb-5 grid gap-x-12 gap-y-8 rounded-[20px] bg-hero p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
        <div>
          <h1 className="text-[1.25rem] font-[590] tracking-[-0.012em]">
            <span className="figure block pb-1.5 text-[clamp(3rem,2rem+4.4vw,4.75rem)]">{naira(out)}</span>
            {out ? "of your capital is still out" : "is still out. All of it has come back"}
          </h1>
          <p className="mt-3 max-w-[42ch] text-soft">
            You put {naira(sum(list, "principal"))} into {plural(list.length, "transaction")}, and{" "}
            {back ? `${naira(back)} has come back` : "nothing has come back yet"}.
          </p>
        </div>
        <MoneySplit title={`Where your ${naira(sum(list, "principal"))} is now`} parts={parts} />
      </section>

      {open.slice(0, 3).map((a) => (
        <Notice
          key={a.id}
          tone={a.severity === "watch" ? "wait" : "risk"}
          icon="alert"
          title={`${a.owner}: ${a.title}`}
          action={
            <LinkButton href={`/transactions/${a.transactionId}?tab=risks`} second>
              {a.recommendations.length ? "See the advice" : "See the details"}
            </LinkButton>
          }
        >
          {a.recommendations.length
            ? whoActs(a.recommendations, me)
            : `${a.detail} Prudent is preparing a recommendation.`}
        </Notice>
      ))}

      <h2 className="mt-8 mb-3 text-xl tracking-[-0.018em]">Your {list.length === 1 ? "investment" : "investments"}</h2>
      <div
        className={`grid items-start gap-5 ${alone ? "xl:grid-cols-[minmax(0,1fr)_400px]" : `md:grid-cols-2 md:items-stretch ${inPairs ? "" : "min-[85rem]:grid-cols-3"}`}`}
      >
        {list.map((t) => (
          <TransactionCard key={t.id} t={t} />
        ))}
        {alone && prices}
      </div>

      <div className={`mt-5 grid items-start gap-5 ${alone ? "" : "xl:grid-cols-[minmax(0,1fr)_400px]"}`}>
        <div className="grid gap-5">
          <Card title="Latest verified reports" flush action={reports.length > 0 && more("/reports", "All reports")}>
            {reports.length ? (
              <div className="rows border-t border-line">
                {reports.slice(0, 4).map((r) => (
                  <ReportLine key={r.id} r={r} />
                ))}
              </div>
            ) : (
              <Empty icon="report" title="No reports yet">
                Prudent publishes one after each visit, with the evidence behind it.
              </Empty>
            )}
          </Card>
          {signs.length > 0 && (
            <Card
              title="Worth watching"
              note="Still inside the agreed limits"
              flush
              action={more("/risks", "All risks")}
            >
              <div className="rows border-t border-line">
                {signs.slice(0, 4).map(({ s, about }) => (
                  <EarlySign key={s.key} s={s} about={about} />
                ))}
              </div>
            </Card>
          )}
        </div>
        {!alone && prices}
      </div>
    </>
  );
}
