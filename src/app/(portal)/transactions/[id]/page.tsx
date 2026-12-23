import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Field } from "@/components/form";
import { PriceFacts, PriceRuler, Trend } from "@/components/market";
import { Key, MoneyMeasure, ReportTag, SeverityTag, StepsMeasure, VolumeMeasure } from "@/components/marks";
import { getDb } from "@/db";
import { margin } from "@/lib/calc";
import { day, naira, nairaFull, pct, plural, today, when } from "@/lib/format";
import { endMandate, raiseAlert, recommend, recordRepayment, resolveAlert } from "@/server/actions";
import { requireViewer } from "@/server/auth";
import { getTransaction, type TransactionDetail } from "@/server/queries";

export const metadata = { title: "Transaction" };
export default async function TransactionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ published?: string }> }) {
  const v = await requireViewer();
  const t = await getTransaction(getDb(), v, (await params).id);
  if (!t) notFound();
  const staff = v.role === "prudent", justPublished = staff && (await searchParams).published;
  const live = t.allAlerts.filter((a) => a.status !== "resolved"), shut = t.allAlerts.filter((a) => a.status === "resolved");
  return (
    <>
      <div className="head"><div><p className="small">{t.ref}, {t.commodity.name.toLowerCase()}</p><h1>{t.title}</h1><p>{t.owner.name} owns this record. {t.investors.map((i) => i.name).join(" and ")} financed it from {day(t.startsOn)} to {day(t.endsOn)}.</p></div>
        {staff && <Link className="btn" href={`/transactions/${t.id}/reports/new`}>Write a report</Link>}</div>
      {justPublished && <p role="status" className="say" style={{ marginBottom: "1.5rem", maxWidth: "none" }}>Published. {t.owner.name} and {t.investors.map((i) => i.name).join(" and ")} can see it now. {live.length ? `${plural(live.length, "alert")} open.` : "Nothing is outside the agreed limits."}</p>}
      <section className="sheet stack" aria-label="Where it stands"><VolumeMeasure t={t} big /><div className="grid gap-6 md:grid-cols-2"><MoneyMeasure t={t} owes={v.role === "investee"} /><StepsMeasure milestones={t.milestones} /></div><Key /></section>
      <div className="split" style={{ marginTop: "1.5rem" }}>
        <div>
          <section className="sheet" id="risks"><h2>Risks and recommendations</h2>
            {t.allAlerts.length ? <div className="rows">{[...live, ...shut].map((a) => <AlertItem key={a.id} a={a} staff={staff} owner={t.owner.name} investor={t.investors[0]?.name} />)}</div> : <p className="empty">Nothing is outside the agreed limits.</p>}
            {staff && <details className="more" style={{ marginTop: "1.25rem" }}><summary className="btn quiet slim">Raise an alert yourself</summary><ActionForm action={raiseAlert} submit="Raise the alert" reset><input type="hidden" name="transactionId" value={t.id} /><div className="grid2"><Field label="Risk" name="title" /><Field as="select" label="How serious" name="severity"><option value="watch">Watch</option><option value="high">High</option><option value="critical">Critical</option></Field><Field wide as="textarea" label="What you know" name="detail" /></div></ActionForm></details>}
          </section>
          <section className="sheet"><h2>Monitoring reports</h2>
            {t.reports.length ? <div className="rows">{t.reports.map((r) => <div key={r.id}><div className="between"><h3><Link className="link" href={`/transactions/${t.id}/reports/${r.id}`}>{r.title}</Link></h3><ReportTag status={r.status} /></div><p className="small soft">Visited {day(r.visitedOn)}, {r.location}. {plural(r.evidence.length, "file")} attached{r.version > 1 ? `. Version ${r.version}` : ""}.</p>{r.tonnesToDate != null && <p className="small">Counted {r.tonnesToDate.toLocaleString("en-NG")} tonnes to date.</p>}</div>)}</div> : <p className="empty">{staff ? "Write the first report after your next visit." : "Prudent has not published a report yet."}</p>}
          </section>
          <Prices t={t} />
        </div>
        <aside>
          <section className="sheet"><h2>{v.role === "investee" ? "What you owe" : "Money"}</h2>
            {t.investors.map((i) => <dl key={i.id} className="facts"><div><dt>{t.investors.length > 1 ? i.name : "Deployed"}</dt><dd>{naira(i.principal)}</dd></div><div><dt>Repaid</dt><dd>{naira(i.repaid)}</dd></div><div><dt>Outstanding</dt><dd>{naira(i.outstanding)}</dd></div></dl>)}
            {t.repayments.length > 0 && <div className="rows small" style={{ marginTop: "1.25rem" }}>{t.repayments.map((r) => <div key={r.id} className="between"><span>{day(r.paidOn)}<br /><span className="soft">{r.reference}</span></span><b>{nairaFull(r.amount)}</b></div>)}</div>}
            {staff && t.investors.filter((i) => i.outstanding > 0 && !i.endedAt).map((i) => <details className="more" key={i.id} style={{ marginTop: "1.25rem" }}><summary className="btn quiet slim">Record a repayment</summary><ActionForm action={recordRepayment} submit="Record repayment" reset><input type="hidden" name="mandateId" value={i.id} /><Field label="Amount, in naira" name="amount" inputMode="numeric" hint={`Up to ${nairaFull(i.outstanding)}`} /><Field label="Date paid" name="paidOn" type="date" max={today()} /><Field label="Bank reference" name="reference" /></ActionForm></details>)}
          </section>
          <section className="sheet"><h2>Milestones</h2><ol className="time">{t.milestones.map((m) => { const late = !m.done && m.dueOn < today(); return <li key={m.id} className={m.done ? "solid" : late ? "gap" : ""}><div>{m.title}<p className="small soft">{m.done ? "Confirmed by Prudent" : late ? `Overdue since ${day(m.dueOn)}` : `Due ${day(m.dueOn)}`}</p></div></li>; })}</ol></section>
          <section className="sheet"><h2>Who can see this</h2><div className="rows">
            <div><h3>{t.owner.name}</h3><p className="small soft">Owns the record</p></div>
            {t.investors.map((i) => <div key={i.id}><h3>{i.name}</h3><p className="small soft">{i.endedAt ? `Access ended ${day(i.endedAt)}` : `Access under contract ${i.contractRef}, since ${day(i.effectiveFrom)}. It cannot be withdrawn while money is outstanding.`}</p>{staff && !i.endedAt && i.outstanding === 0 && <div style={{ marginTop: ".7rem" }}><ActionForm action={endMandate} submit="End access" quiet slim confirm="The contract is fully repaid."><input type="hidden" name="id" value={i.id} /></ActionForm></div>}</div>)}
            <div><h3>Prudent</h3><p className="small soft">Collects, checks and publishes</p></div>
          </div></section>
          <section className="sheet"><h2>What was agreed</h2><p className="small">{t.activity}</p><dl className="facts small" style={{ marginTop: "1rem" }}><div><dt>Volume alert</dt><dd>Over {pct(t.shortfallThresholdPct)} short</dd></div><div><dt>Price alert</dt><dd>Down over {pct(t.priceDropThresholdPct)} in 30 days</dd></div></dl></section>
        </aside>
      </div>
      <section className="sheet" style={{ marginTop: "1.5rem" }}><h2>History</h2><ol className="time">{t.history.map((h) => <li key={h.id} className={h.internal ? "" : "solid"}><div><p>{h.summary}.</p><p className="small soft">{h.actor}, {when(h.createdAt)}{h.internal ? ". Only Prudent sees this entry" : ""}</p></div></li>)}</ol></section>
    </>
  );
}

function AlertItem({ a, staff, owner, investor }: { a: TransactionDetail["allAlerts"][number]; staff: boolean; owner: string; investor?: string }) {
  const shut = a.status === "resolved";
  return (
    <div><div className={`alert${shut ? " shut" : ""}`}><div className="between"><h3>{a.title}</h3>{shut ? <span className="tag old">Closed</span> : <SeverityTag severity={a.severity} />}</div><p>{a.detail}</p><p className="small soft">Raised {a.kind === "manual" ? "by Prudent" : "automatically"}, {when(a.raisedAt)}</p></div>
      {a.recommendations.map((r) => <div key={r.id} className="advice"><p><b>{r.owner}:</b> {r.action}</p><p className="small soft">Recommended {day(r.createdAt)}{r.dueOn ? `, to do by ${day(r.dueOn)}` : ""}</p></div>)}
      {!shut && !a.recommendations.length && !staff && <p className="small soft" style={{ marginTop: ".7rem" }}>Prudent is preparing a recommendation.</p>}
      {staff && !shut && <div className="flex flex-wrap items-start gap-3" style={{ marginTop: "1rem" }}><details className="more"><summary className={`btn slim${a.recommendations.length ? " quiet" : ""}`}>Recommend an action</summary><ActionForm action={recommend} submit="Share with both parties" reset><input type="hidden" name="alertId" value={a.id} /><Field as="textarea" label="What should happen" name="action" /><div className="grid2"><Field label="Who acts" name="owner" list={`who-${a.id}`} defaultValue={owner} /><Field label="Do it by" name="dueOn" type="date" hint="Optional" /></div><datalist id={`who-${a.id}`}><option value={owner} />{investor && <option value={investor} />}<option value="Prudent" /></datalist></ActionForm></details><ActionForm action={resolveAlert} submit="Close alert" quiet slim className=""><input type="hidden" name="id" value={a.id} /></ActionForm></div>}
    </div>
  );
}

function Prices({ t }: { t: TransactionDetail }) {
  const m = t.market, usable = m.commodity.comparable && m.nairaPerTonne && !m.stale;
  const now = usable ? Math.round(m.nairaPerTonne! * 100) : null, tonnes = t.verifiedTonnes ?? 0;
  const plan = t.buyPerTonne && t.sellPerTonne ? margin(t.buyPerTonne, t.sellPerTonne) : null, real = now && t.buyPerTonne ? margin(t.buyPerTonne, now) : null;
  return (
    <section className="sheet"><h2>Market price</h2><div className="grid gap-6 md:grid-cols-2"><PriceFacts m={m} />
      {plan && <div><h3>Margin</h3><dl className="facts small" style={{ marginTop: ".7rem" }}><div><dt>As planned</dt><dd>{naira(plan.perTonne)} a tonne ({pct(plan.pct)})</dd></div>{real && <><div><dt>If sold at market now</dt><dd>{naira(real.perTonne)} a tonne ({pct(real.pct)})</dd></div>{tonnes > 0 && <div><dt>On the {tonnes.toLocaleString("en-NG")} t counted</dt><dd>{naira(real.perTonne * tonnes)}</dd></div>}{tonnes > 0 && <div><dt>Goods at market value</dt><dd>{naira(now! * tonnes)}</dd></div>}</>}</dl><p className="small soft" style={{ marginTop: ".7rem" }}>Before storage, transport and finance costs.</p></div>}</div>
      {now && t.buyPerTonne && t.sellPerTonne ? <div style={{ marginTop: "1.5rem" }}><PriceRuler buy={t.buyPerTonne} sell={t.sellPerTonne} market={now} /></div> : null}
      {m.series.length >= 5 && <div style={{ marginTop: "1.5rem" }}><Trend m={m} /></div>}
    </section>
  );
}
