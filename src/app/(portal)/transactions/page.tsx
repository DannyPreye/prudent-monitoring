import Link from "next/link";
import { Key, MoneyMeasure, SeverityTag, StepsMeasure, VolumeMeasure } from "@/components/marks";
import { getDb } from "@/db";
import { naira } from "@/lib/format";
import { requirePrudent } from "@/server/auth";
import { listTransactions } from "@/server/queries";

export const metadata = { title: "Transactions" };
export default async function Transactions() {
  const list = await listTransactions(getDb(), await requirePrudent());
  return (
    <>
      <div className="head"><div><h1>Transactions</h1><p>Everything Prudent is monitoring.</p></div><Link className="btn" href="/transactions/new">Open a transaction</Link></div>
      <section className="sheet"><div style={{ marginBottom: "1.4rem" }}><Key /></div>
        {list.length ? <div className="rows">{list.map((t) => <article key={t.id}>
          <div className="between" style={{ marginBottom: "1rem" }}><div><h2><Link className="link" href={`/transactions/${t.id}`}>{t.owner.name}</Link></h2><p className="small soft">{t.ref}, {t.commodity.name.toLowerCase()}, financed by {t.investors.map((i) => i.name).join(", ")}</p></div><div className="between">{t.alerts[0] && <SeverityTag severity={t.alerts[0].severity} />}<b>{naira(t.outstanding)} out</b></div></div>
          <div className="grid gap-5 md:grid-cols-3"><VolumeMeasure t={t} /><MoneyMeasure t={t} /><StepsMeasure milestones={t.milestones} /></div>
        </article>)}</div> : <p className="empty">Open the first transaction to start monitoring.</p>}
      </section>
    </>
  );
}
