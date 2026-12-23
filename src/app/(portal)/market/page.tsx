import { ActionForm, Field } from "@/components/form";
import { PriceFacts, Trend } from "@/components/market";
import { getDb } from "@/db";
import { day, money, today, when } from "@/lib/format";
import { enterPrice, refreshPrices } from "@/server/actions";
import { requireViewer } from "@/server/auth";
import { listFeedRuns, listMarkets } from "@/server/queries";

export const metadata = { title: "Prices" };
export default async function MarketPage() {
  const v = await requireViewer(), staff = v.role === "prudent", db = getDb();
  const markets = await listMarkets(db, v), runs = staff ? await listFeedRuns(db) : [];
  return (
    <>
      <div className="head"><div><h1>Prices</h1><p>{staff ? "Checked every day. Each price shows where it came from and how old it is." : "Market prices for the goods in your transactions."}</p></div>{staff && <ActionForm action={refreshPrices} submit="Check prices now" quiet className="form" />}</div>
      <div className={staff ? "split" : ""}><div>
        {markets.map((m) => <section key={m.commodity.id} className="sheet"><h2>{m.commodity.name}</h2><div className={m.series.length >= 5 ? "grid gap-6 md:grid-cols-2" : ""}><PriceFacts m={m} /><Trend m={m} /></div>
          {m.others.length > 0 && <div style={{ marginTop: "1.25rem" }}><h3>Other sources</h3><div className="rows small" style={{ marginTop: ".7rem" }}>{m.others.map((o) => <div key={o.id} className="between"><a className="link" href={o.sourceUrl} target="_blank" rel="noreferrer">{o.source}</a><span><b>{money(o.perTonne, o.perTonneCurrency)}</b> a tonne, {day(o.asOf)}</span></div>)}</div></div>}</section>)}
        {!markets.length && <p className="sheet empty">Prices appear here once you have a transaction.</p>}
      </div>
      {staff && <aside>
        <section className="sheet"><h2>Sources</h2>{runs.length ? <div className="rows">{runs.map((r) => <div key={r.source}><div className="between"><b>{r.source}</b><span className={`tag ${r.ok ? "done" : "old"}`}>{r.ok ? "Working" : r.message.startsWith("Not connected") ? "Not connected" : "Not working"}</span></div><p className="small soft">{r.ok ? "Checked" : `${r.message.replace("Not connected: no", "No")}. Checked`} {when(r.ranAt)}</p></div>)}</div> : <p className="empty">No source has been checked yet.</p>}</section>
        <section className="sheet"><h2>Enter a price by hand</h2><p className="small soft" style={{ marginBottom: "1rem" }}>For goods no feed covers, such as Nigerian sesame. It will be labelled as entered by hand.</p>
          <ActionForm action={enterPrice} submit="Save price" reset><Field as="select" label="Commodity" name="commodityId">{markets.map((m) => <option key={m.commodity.id} value={m.commodity.id}>{m.commodity.name}</option>)}</Field><Field label="Price" name="price" inputMode="decimal" /><div className="grid2"><Field as="select" label="Currency" name="currency"><option value="NGN">Naira</option><option value="USD">US dollars</option></Field><Field as="select" label="Per" name="unit"><option value="kg">Kilogram</option><option value="tonne">Tonne</option></Field></div><Field label="Date of the price" name="asOf" type="date" max={today()} /><Field label="Source" name="source" /><Field label="Link to the source" name="sourceUrl" type="url" /></ActionForm></section>
      </aside>}</div>
    </>
  );
}
