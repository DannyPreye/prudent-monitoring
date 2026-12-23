import Link from "next/link";
import { Key, MoneyMeasure, ReportTag, SeverityTag, StepsMeasure, VolumeMeasure } from "@/components/marks";
import { getDb } from "@/db";
import { day, naira, plural, today } from "@/lib/format";
import type { Viewer } from "@/server/access";
import { requireViewer } from "@/server/auth";
import { getDesk, getOwnBusiness, listOrganisations, listTransactions, type TransactionSummary } from "@/server/queries";

export default async function Home() {
  const v = await requireViewer();
  const list = await listTransactions(getDb(), v);
  return v.role === "prudent" ? <Desk list={list} /> : v.role === "investor" ? <Capital list={list} viewer={v} /> : <Business list={list} viewer={v} />;
}
const sum = (l: TransactionSummary[], k: "principal" | "repaid" | "outstanding") => l.reduce((n, t) => n + t[k], 0);
const worst = (l: TransactionSummary[]) => l.flatMap((t) => t.alerts.map((a) => ({ a, t }))).sort((x, y) => ["critical", "high", "watch"].indexOf(x.a.severity) - ["critical", "high", "watch"].indexOf(y.a.severity));

function Risks({ list, title }: { list: TransactionSummary[]; title: string }) {
  const found = worst(list);
  return (
    <section className="sheet urgent"><h2>{title}</h2>
      {found.length ? <div className="rows">{found.map(({ a, t }) => (
        <div key={a.id}><div className="alert">
          <div className="between"><h3><Link className="link" href={`/transactions/${t.id}#risks`}>{a.title}</Link></h3><SeverityTag severity={a.severity} /></div>
          <p className="small soft">{t.owner.name}, {t.commodity.name.toLowerCase()}</p>
          <p className="small">{a.status === "mitigating" ? "Prudent has recommended an action." : "Prudent is preparing a recommendation."}</p>
        </div></div>))}</div> : <p className="empty">Nothing is outside the agreed limits.</p>}
    </section>
  );
}

async function Desk({ list }: { list: TransactionSummary[] }) {
  const [{ pending, alerts }, orgs] = await Promise.all([getDesk(getDb()), listOrganisations(getDb())]);
  const joined = orgs.filter((o) => !o.checkedAt), jobs = alerts.length + joined.length + pending.length;
  const upcoming = list.flatMap((t) => t.milestones.filter((m) => !m.done).map((m) => ({ m, t }))).sort((a, b) => a.m.dueOn.localeCompare(b.m.dueOn)).slice(0, 6);
  return (
    <>
      <div className="head"><div><h1>{jobs ? `${plural(jobs, "thing")} to move forward` : "You are all caught up"}</h1><p>{naira(sum(list, "outstanding"))} is outstanding across {plural(list.length, "transaction")}.</p></div><Link className="btn" href="/transactions/new">Open a transaction</Link></div>
      <div className="split">
        <section className="sheet"><h2>Next actions</h2>
          {jobs ? <div className="rows">
            {alerts.map(({ a, ref, owner }) => <div key={a.id} className="between" style={{ alignItems: "center" }}><div className="alert"><h3>{a.title}</h3><p className="small soft">{owner}, {ref}. Neither party has a recommendation yet.</p></div><Link className="btn slim" href={`/transactions/${a.transactionId}#risks`}>Recommend an action</Link></div>)}
            {joined.map((o) => <div key={o.id} className="between" style={{ alignItems: "center" }}><div><h3>{o.name}</h3><p className="small soft">New {o.kind}, signed up {day(o.createdAt)}</p></div><Link className="btn slim quiet" href="/profiles#new">Check the business</Link></div>)}
            {pending.map((r) => <div key={r.id} className="between" style={{ alignItems: "center" }}><div><h3>{r.title}{r.version > 1 ? `, version ${r.version}` : ""}</h3><p className="small soft" style={{ marginTop: ".25rem" }}><ReportTag status={r.status} /> {r.owner}, visited {day(r.visitedOn)}</p></div><Link className="btn slim quiet" href={`/transactions/${r.transactionId}/reports/${r.id}`}>{r.status === "draft" ? "Check and verify" : "Publish"}</Link></div>)}
          </div> : <p className="empty">New sign-ups, drafts and alerts will appear here.</p>}
        </section>
        <section className="sheet"><h2>Milestones ahead</h2>
          {upcoming.length ? <ol className="time">{upcoming.map(({ m, t }) => <li key={m.id} className={m.dueOn < today() ? "gap" : ""}><div><Link className="link" href={`/transactions/${t.id}`}>{m.title}</Link><p className="small soft">{t.owner.name}, {m.dueOn < today() ? "was due" : "due"} {day(m.dueOn)}</p></div></li>)}</ol> : <p className="empty">No milestones are waiting.</p>}
        </section>
      </div>
    </>
  );
}

function Capital({ list, viewer }: { list: TransactionSummary[]; viewer: Viewer }) {
  if (!list.length) return <Waiting viewer={viewer} next="Prudent links your first investment" detail="You will see where your money is and what has been counted" />;
  const top = Math.max(...list.map((t) => t.principal)), flagged = list.filter((t) => t.alerts.length).length;
  return (
    <>
      <div className="head"><div><h1>{naira(sum(list, "outstanding"))} of your capital is still out</h1><p>You deployed {naira(sum(list, "principal"))} across {plural(list.length, "transaction")} and {naira(sum(list, "repaid"))} has come back. {flagged ? `${flagged === 1 ? (list.length === 1 ? "It needs" : "One needs") : `${flagged} need`} your attention.` : list.length === 1 ? "It is within the agreed limits." : "All are within the agreed limits."}</p></div></div>
      <section className="sheet"><div className="between" style={{ marginBottom: "1rem" }}><h2>Where it is</h2><p className="small soft">Longer bars hold more of your money. Solid is repaid.</p></div>
        {[...list].sort((a, b) => b.outstanding - a.outstanding).map((t) => (
          <Link key={t.id} href={`/transactions/${t.id}`} className="stake">
            <div><h3>{t.owner.name}</h3><p className="small soft">{t.commodity.name}, ends {day(t.endsOn)}</p>{t.alerts[0] && <p style={{ marginTop: ".35rem" }}><SeverityTag severity={t.alerts[0].severity} /></p>}</div>
            <div className="measure" style={{ width: `${Math.max(18, (t.principal / top) * 100)}%` }}><div className="bar" aria-hidden><i className="solid" style={{ width: `${t.repaidPct}%` }} /></div><p className="foot">{naira(t.repaid)} repaid of {naira(t.principal)}</p></div>
            <div className="amt"><b>{naira(t.outstanding)}</b><span className="small soft">outstanding</span></div>
          </Link>))}
      </section>
      <div className="split" style={{ marginTop: "1.5rem" }}>
        <section className="sheet"><div className="between" style={{ marginBottom: "1.25rem" }}><h2>Progress on the ground</h2><Key /></div>
          <div className="rows">{list.map((t) => <div key={t.id}><h3 style={{ marginBottom: ".8rem" }}><Link className="link" href={`/transactions/${t.id}`}>{t.title}</Link></h3><div className="grid2"><VolumeMeasure t={t} /><StepsMeasure milestones={t.milestones} /></div></div>)}</div>
        </section>
        <Risks list={list} title="Risks to your capital" />
      </div>
    </>
  );
}

function Business({ list, viewer }: { list: TransactionSummary[]; viewer: Viewer }) {
  if (!list.length) return <Waiting viewer={viewer} next="Prudent opens your first transaction" detail="You will see your goods, repayments and milestones" />;
  const investors = [...new Map(list.flatMap((t) => t.investors.filter((i) => !i.endedAt)).map((i) => [i.investorId, i.name])).values()];
  return (
    <>
      <div className="head"><div><h1>{sum(list, "outstanding") ? `You have ${naira(sum(list, "outstanding"))} left to repay` : "You have repaid everything"}</h1><p>These records belong to {list[0].owner.name}. Prudent checks and maintains them for you. {investors.length ? `${investors.join(" and ")} can see them.` : "No investor can see them now."}</p></div></div>
      <div className="split">
        <div>{list.map((t) => <section key={t.id} className="sheet"><div className="between" style={{ marginBottom: "1.4rem" }}><div><h2>{t.title}</h2><p className="small soft">{t.ref}, ends {day(t.endsOn)}</p></div><Link className="btn quiet slim" href={`/transactions/${t.id}`}>Open the record</Link></div><div className="stack"><VolumeMeasure t={t} big /><MoneyMeasure t={t} owes /><StepsMeasure milestones={t.milestones} /></div><div style={{ marginTop: "1.5rem" }}><Key /></div></section>)}</div>
        <Risks list={list} title="Risks to fix" />
      </div>
    </>
  );
}
async function Waiting({ viewer, next, detail }: { viewer: Viewer; next: string; detail: string }) {
  const org = await getOwnBusiness(getDb(), viewer), checked = !!org?.checkedAt;
  return (
    <>
      <div className="head"><div><h1>{checked ? "You are ready to go" : "You are signed up"}</h1><p>{checked ? `Prudent has confirmed ${org!.name}. There is nothing you need to do.` : `Prudent is checking ${org?.name ?? "your business"}. There is nothing you need to do.`}</p></div></div>
      <div className="split">
        <section className="sheet"><h2>What happens next</h2><ol className="time">
          <li className="solid"><div>You set up your account<p className="small soft">Done</p></div></li>
          <li className={checked ? "solid" : ""}><div>Prudent checks your business<p className="small soft">{checked ? "Done" : `They will use the email you signed up with if they need anything`}</p></div></li>
          <li><div>{next}<p className="small soft">{detail}</p></div></li>
        </ol></section>
        <section className="sheet"><h2>While you wait</h2><p>See today’s prices for the commodities Prudent follows.</p><p style={{ marginTop: "1rem" }}><Link className="btn quiet" href="/market">See prices</Link></p></section>
      </div>
    </>
  );
}
