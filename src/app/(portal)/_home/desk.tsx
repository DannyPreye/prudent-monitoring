import Link from "next/link";
import { hueOf } from "@/components/emblem";
import { Icon, type IconName } from "@/components/icons";
import { MoneySplit } from "@/components/split";
import { toneOf } from "@/components/status";
import { TransactionRow } from "@/components/transaction";
import { Card, DateLeaf, Empty, LinkButton, PageHead, Tile, type Tone } from "@/components/ui";
import { getDb } from "@/db";
import { day, inDays, naira, plural, today, weekday } from "@/lib/format";
import type { Viewer } from "@/server/access";
import { getDesk, listMarkets, listOrganisations, type TransactionSummary } from "@/server/queries";

type Job = { key: string; icon: IconName; tone: Tone; title: string; note: string; href: string; label: string };
const sum = (l: TransactionSummary[], k: "principal" | "repaid" | "outstanding") => l.reduce((n, t) => n + t[k], 0);

/** Everything waiting for Prudent, most urgent first. Each leads straight to the form that deals with it. */
async function findJobs(viewer: Viewer, list: TransactionSummary[]): Promise<Job[]> {
  const db = getDb(),
    traded = new Set(list.map((t) => t.commodityId));
  const [{ pending, alerts }, orgs, markets] = await Promise.all([
    getDesk(db),
    listOrganisations(db),
    listMarkets(db, viewer),
  ]);
  return [
    ...alerts.map(({ a, ref, owner }) => ({
      key: a.id,
      icon: "alert" as const,
      tone: toneOf(a.severity),
      title: a.title,
      note: `${owner}, ${ref}. Neither party has been told what to do yet.`,
      href: `/transactions/${a.transactionId}?tab=risks&do=recommend&alert=${a.id}`,
      label: "Recommend an action",
    })),
    ...orgs
      .filter((o) => !o.checkedAt)
      .map((o) => ({
        key: o.id,
        icon: "building" as const,
        tone: "wait" as const,
        title: `${o.name} wants to join`,
        note: `New ${o.kind}, signed up ${day(o.createdAt)}.`,
        href: `/businesses/${o.id}`,
        label: "Check the business",
      })),
    ...pending.map((r) => ({
      key: r.id,
      icon: r.status === "draft" ? ("edit" as const) : ("send" as const),
      tone: "wait" as const,
      title: `${r.title}${r.version > 1 ? `, version ${r.version}` : ""}`,
      note: `${r.owner}, visited ${day(r.visitedOn)}. ${r.status === "draft" ? "A draft: nobody outside Prudent can see it." : "Verified, but not published yet."}`,
      href: `/transactions/${r.transactionId}/reports/${r.id}`,
      label: r.status === "draft" ? "Check and verify" : "Publish it",
    })),
    ...markets
      .filter((m) => traded.has(m.commodity.id) && (!m.latest || m.stale))
      .map((m) => ({
        key: m.commodity.id,
        icon: "chart" as const,
        tone: "plain" as const,
        title: `The ${m.commodity.name.toLowerCase()} price is ${m.latest ? "out of date" : "missing"}`,
        note: m.latest
          ? `It is from ${day(m.latest.asOf)}, so margins are hidden until it is updated.`
          : "Margins stay hidden until there is one.",
        href: `/market?do=enter&commodity=${m.commodity.id}`,
        label: "Enter a price",
      })),
  ];
}

export async function Desk({ viewer, list }: { viewer: Viewer; list: TransactionSummary[] }) {
  const jobs = await findJobs(viewer, list),
    out = sum(list, "outstanding");
  const upcoming = list
    .filter((t) => t.outstanding)
    .flatMap((t) => t.milestones.filter((m) => !m.done).map((m) => ({ m, t })))
    .sort((a, b) => a.m.dueOn.localeCompare(b.m.dueOn))
    .slice(0, 5);
  const goods = Object.values(Object.groupBy(list, (t) => t.commodity.slug))
    .map((l) => ({
      key: l![0].commodity.slug,
      label: l![0].commodity.name,
      sub: plural(l!.length, "transaction"),
      amount: sum(l!, "outstanding"),
      hue: hueOf(l![0].commodity.slug),
    }))
    .sort((a, b) => b.amount - a.amount);
  return (
    <>
      <PageHead
        title={jobs.length ? `${plural(jobs.length, "thing")} to move forward` : "You are all caught up"}
        sub={weekday(today())}
        actions={
          <LinkButton href="/transactions/new" icon="plus">
            Open a transaction
          </LinkButton>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-5">
          <Card title="To do now" flush>
            {jobs.length ? (
              <ol className="rows border-t border-line">
                {jobs.map((j, i) => (
                  <li
                    key={j.key}
                    className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 px-5 py-4 sm:flex sm:items-center sm:px-6"
                  >
                    <Tile icon={j.icon} tone={j.tone} />
                    <div className="min-w-0 sm:flex-1">
                      <h3>{j.title}</h3>
                      <p className="meta">{j.note}</p>
                    </div>
                    <LinkButton href={j.href} small second={i > 0} className="max-sm:col-span-2 max-sm:w-full">
                      {j.label}
                    </LinkButton>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty icon="check" title="Nothing is waiting for you">
                New alerts, sign-ups, drafts and outdated prices appear here.
              </Empty>
            )}
          </Card>
          <Card
            title="Transactions"
            flush
            action={
              list.length > 0 && (
                <Link className="link inline-flex items-center gap-1" href="/transactions">
                  See all <Icon name="right" size={16} />
                </Link>
              )
            }
          >
            {list.length ? (
              <div className="rows border-t border-line">
                {list.slice(0, 6).map((t) => (
                  <TransactionRow key={t.id} t={t} staff />
                ))}
              </div>
            ) : (
              <Empty
                icon="box"
                title="No transactions yet"
                action={
                  <LinkButton href="/transactions/new" icon="plus">
                    Open a transaction
                  </LinkButton>
                }
              >
                Open the first one to start monitoring.
              </Empty>
            )}
          </Card>
        </div>
        <div className="grid gap-5">
          <section className="rounded-[20px] bg-hero p-6" aria-labelledby="portfolio">
            <h2 id="portfolio" className="text-[0.9375rem] font-[570] text-soft">
              Outstanding across {plural(list.length, "transaction")}
            </h2>
            <p className="figure mt-1.5 text-[3rem]">{naira(out)}</p>
            <p className="mt-1.5 text-soft">
              {naira(sum(list, "repaid"))} of {naira(sum(list, "principal"))} has been repaid.
            </p>
            {out > 0 && (
              <div className="mt-6 border-t border-ink/10 pt-5">
                <MoneySplit title="By commodity" parts={goods} />
              </div>
            )}
          </section>
          <Card title="Milestones coming up" flush>
            {upcoming.length ? (
              <ol className="rows border-t border-line">
                {upcoming.map(({ m, t }) => {
                  const late = m.dueOn < today();
                  return (
                    <li key={m.id} className="opens flex items-center gap-4 px-5 py-3.5 sm:px-6">
                      <DateLeaf on={m.dueOn} tone={late ? "risk" : "plain"} />
                      <div className="min-w-0">
                        <h3>
                          <Link className="cover" href={`/transactions/${t.id}`}>
                            {m.title}
                          </Link>
                        </h3>
                        <p className="meta">
                          {t.owner.name},{" "}
                          <span className={late ? "font-[590] text-risk" : ""}>
                            {late ? `overdue, ${inDays(m.dueOn)}` : inDays(m.dueOn)}
                          </span>
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty icon="calendar" title="No milestones are waiting" />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
