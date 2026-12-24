import { DrawerButton } from "@/components/drawer";
import { Emblem } from "@/components/emblem";
import { ActionForm } from "@/components/form";
import { CommodityForm, PriceForm } from "@/components/forms";
import { NoPrice, PriceHistory, PriceNow, PriceSource, usablePrice } from "@/components/price";
import { Card, Chip, Empty, Facts, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { priceExposure } from "@/lib/calc";
import { day, money, naira, plural, tonnesText, when } from "@/lib/format";
import { refreshPrices } from "@/server/actions";
import { requireViewer } from "@/server/auth";
import { listFeedRuns, listMarkets, myTransactions, type Market, type TransactionSummary } from "@/server/queries";

export const metadata = { title: "Prices" };

/** How much of the money in these goods moves with this price. */
function Exposure({ m, deals }: { m: Market; deals: TransactionSummary[] }) {
  const now = usablePrice(m), counted = deals.reduce((n, t) => n + (t.verifiedTonnes ?? 0), 0);
  if (!deals.length) return null;
  const x = now && counted ? priceExposure(counted, now, now) : null;
  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="mb-3">What rides on it</h3>
      <Facts items={[["Transactions", plural(deals.length, "transaction")], ["Goods counted", tonnesText(counted)], !!x && ["Worth at this price", naira(x.value)], !!x && ["If the price falls 10%", `${naira(x.tenPctFall)} less`]]} />
    </div>
  );
}

function CommodityCard({ m, deals }: { m: Market; deals: TransactionSummary[] }) {
  return (
    <Card className="overflow-hidden" flush>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3.5"><Emblem slug={m.commodity.slug} size={48} /><div><h2 className="text-xl tracking-[-0.018em]">{m.commodity.name}</h2><p className="meta">{m.commodity.benchmark}</p></div></div>
          {m.latest ? <><PriceNow m={m} /><div className="mt-6">{m.series.length >= 5 ? <PriceHistory m={m} /> : <p className="text-soft">A chart appears once there are at least five prices from this source. There {m.series.length === 1 ? "is one" : `are ${m.series.length}`} so far.</p>}</div></> : <NoPrice />}
        </div>
        <div className="border-t border-line bg-sunk p-5 sm:p-6 lg:border-t-0 lg:border-l">
          <h3 className="mb-3">Where it comes from</h3>
          {m.latest ? <PriceSource m={m} /> : <p className="text-soft">No source has given us a price.</p>}
          {m.others.length > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <h3 className="mb-3">Other sources</h3>
              <ul className="grid gap-3 text-sm">{m.others.map((o) => <li key={o.id}><b className="tabular-nums">{money(o.perTonne, o.perTonneCurrency)}</b> a tonne, {day(o.asOf)}<br /><a className="link" href={o.sourceUrl} target="_blank" rel="noreferrer">{o.source}</a></li>)}</ul>
            </div>
          )}
          <Exposure m={m} deals={deals} />
        </div>
      </div>
    </Card>
  );
}

export default async function Prices({ searchParams }: { searchParams: Promise<{ do?: string; commodity?: string }> }) {
  const v = await requireViewer(), staff = v.role === "prudent", db = getDb(), list = await myTransactions(), asked = await searchParams;
  const [markets, runs] = await Promise.all([listMarkets(db, v, list), staff ? listFeedRuns(db) : []]);
  return (
    <>
      <PageHead title="Prices" sub={staff ? "Checked every day. Each price shows where it came from and how old it is." : list.length ? "Market prices for the goods in your transactions." : "Market prices for the goods Prudent follows."}
        actions={staff && (
          <>
            <ActionForm action={refreshPrices} submit="Check prices now" icon="refresh" look="second" className="grid gap-2" />
            <DrawerButton label="Enter a price" icon="edit" title="Enter a price by hand" intro="For goods no feed covers, such as Nigerian sesame. It is labelled as entered by hand." startOpen={asked.do === "enter"}><PriceForm commodities={markets.map((m) => ({ id: m.commodity.id, name: m.commodity.name }))} chosen={asked.commodity} /></DrawerButton>
          </>
        )} />
      <div className="grid gap-5">
        {markets.map((m) => <CommodityCard key={m.commodity.id} m={m} deals={list.filter((t) => t.commodityId === m.commodity.id)} />)}
        {!markets.length && <Card><Empty icon="chart" title="No commodities yet" /></Card>}
        {staff && (
          <Card title="Price sources" flush action={<DrawerButton label="Add a commodity" icon="plus" look="second small"><CommodityForm /></DrawerButton>}>
            {runs.length ? (
              <ul className="rows border-t border-line">{runs.map((r) => <li key={r.source} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6"><div><b>{r.source}</b><p className="meta">{r.ok ? "Checked" : `${r.message.replace("Not connected: no", "No")}. Checked`} {when(r.ranAt)}</p></div><Chip tone={r.ok ? "good" : "plain"} icon={r.ok ? "check" : "info"}>{r.ok ? "Working" : r.message.startsWith("Not connected") ? "Not connected" : "Not working"}</Chip></li>)}</ul>
            ) : <Empty icon="refresh" title="No source has been checked yet" />}
          </Card>
        )}
      </div>
    </>
  );
}
