import Link from "next/link";
import { DrawerButton } from "@/components/drawer";
import { Emblem } from "@/components/emblem";
import { ActionForm } from "@/components/form";
import { CommodityForm, PriceForm } from "@/components/forms";
import { NoPrice, PriceHistory, PriceNow, PriceSource, usablePrice } from "@/components/price";
import { Card, Chip, Empty, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { margin, priceExposure } from "@/lib/calc";
import { day, money, naira, pct, plural, tonnesText, when } from "@/lib/format";
import { refreshPrices } from "@/server/actions";
import { requireViewer } from "@/server/auth";
import { listFeedRuns, listMarkets, myTransactions, type Market, type TransactionSummary } from "@/server/queries";

export const metadata = { title: "Prices" };

/** What this price means for the money already in these goods. */
function Exposure({ m, deals }: { m: Market; deals: TransactionSummary[] }) {
  const now = usablePrice(m),
    counted = deals.reduce((n, t) => n + (t.verifiedTonnes ?? 0), 0),
    x = now && counted ? priceExposure(counted, now, now) : null;
  return (
    <section className="mt-7 border-t border-line pt-5">
      <h3>What rides on it</h3>
      <p className="prose-width mt-1 text-soft">
        {counted ? (
          <>
            <b className="text-ink">{tonnesText(counted)} counted</b> in {plural(deals.length, "transaction")}
          </>
        ) : (
          <>{plural(deals.length, "transaction")}, with nothing counted yet</>
        )}
        {x ? (
          <>
            , worth <b className="text-ink">{naira(x.value)}</b> at this price. If the price falls 10%, that is{" "}
            {naira(x.tenPctFall)} less.
          </>
        ) : (
          "."
        )}
      </p>
      <ul className="rows mt-4 border-t border-line">
        {deals.map((t) => {
          const plan = t.buyPerTonne && t.sellPerTonne ? margin(t.buyPerTonne, t.sellPerTonne) : null,
            real = now && t.buyPerTonne ? margin(t.buyPerTonne, now) : null,
            shown = real ?? plan;
          return (
            <li key={t.id} className="py-3.5 last:pb-0">
              <Link className="link" href={`/transactions/${t.id}?tab=prices`}>
                {t.owner.name}, {t.title}
              </Link>
              <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
                {t.buyPerTonne && (
                  <div>
                    <dt className="text-soft">Bought at</dt>
                    <dd className="font-[590] tabular-nums">{naira(t.buyPerTonne)} a tonne</dd>
                  </div>
                )}
                {t.sellPerTonne && (
                  <div>
                    <dt className="text-soft">Plan to sell at</dt>
                    <dd className="font-[590] tabular-nums">{naira(t.sellPerTonne)} a tonne</dd>
                  </div>
                )}
                {shown && (
                  <div>
                    <dt className="text-soft">{real ? "Margin if sold now" : "Planned margin"}</dt>
                    <dd className={`font-[590] tabular-nums ${shown.perTonne < 0 ? "text-risk" : ""}`}>
                      {naira(shown.perTonne)} ({pct(shown.pct)})
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CommodityCard({ m, deals }: { m: Market; deals: TransactionSummary[] }) {
  return (
    <Card className="overflow-hidden" flush>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
            <div className="flex items-center gap-3.5">
              <Emblem slug={m.commodity.slug} size={48} />
              <div>
                <h2 className="text-xl tracking-[-0.018em]">{m.commodity.name}</h2>
                <p className="meta">{m.commodity.benchmark}</p>
              </div>
            </div>
            {m.latest && <PriceNow m={m} />}
          </div>
          {!m.latest ? (
            <NoPrice />
          ) : m.series.length >= 5 ? (
            <div className="mt-6">
              <PriceHistory m={m} />
            </div>
          ) : (
            <p className="meta mt-5">
              The chart starts once this source has given five prices. It has given{" "}
              {["none", "one", "two", "three", "four"][m.series.length]} so far.
            </p>
          )}
          {deals.length > 0 && <Exposure m={m} deals={deals} />}
        </div>
        <div className="border-t border-line bg-sunk p-5 sm:p-6 lg:border-t-0 lg:border-l">
          <h3 className="mb-3">Where it comes from</h3>
          {m.latest ? <PriceSource m={m} /> : <p className="text-soft">No source has given us a price.</p>}
          {m.others.length > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <h3 className="mb-3">Other sources</h3>
              <ul className="grid gap-3 text-sm">
                {m.others.map((o) => (
                  <li key={o.id}>
                    <b className="tabular-nums">{money(o.perTonne, o.perTonneCurrency)}</b> a tonne, {day(o.asOf)}
                    <br />
                    <a className="link" href={o.sourceUrl} target="_blank" rel="noreferrer">
                      {o.source}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

export default async function Prices({ searchParams }: { searchParams: Promise<{ commodity?: string }> }) {
  const v = await requireViewer(),
    staff = v.role === "prudent",
    db = getDb(),
    list = await myTransactions(),
    asked = await searchParams;
  const [markets, runs] = await Promise.all([listMarkets(db, v, list), staff ? listFeedRuns(db) : []]);
  return (
    <>
      <PageHead
        title="Prices"
        sub={
          staff
            ? "Checked every day. Each price shows where it came from and how old it is."
            : list.length
              ? "Market prices for the goods in your transactions."
              : "Market prices for the goods Prudent follows."
        }
        actions={
          staff && (
            <>
              <ActionForm
                action={refreshPrices}
                submit="Check prices now"
                icon="refresh"
                look="second"
                className="grid gap-2"
              />
              <DrawerButton
                label="Enter a price"
                icon="edit"
                title="Enter a price by hand"
                intro="For goods no feed covers, such as Nigerian sesame. It is labelled as entered by hand."
                opensOn={{ do: "enter" }}
              >
                <PriceForm
                  commodities={markets.map((m) => ({ id: m.commodity.id, name: m.commodity.name }))}
                  chosen={asked.commodity}
                />
              </DrawerButton>
            </>
          )
        }
      />
      <div className="grid gap-5">
        {markets.map((m) => (
          <CommodityCard
            key={m.commodity.id}
            m={m}
            deals={list.filter((t) => t.commodityId === m.commodity.id && t.outstanding)}
          />
        ))}
        {!markets.length && (
          <Card>
            <Empty icon="chart" title="No commodities yet" />
          </Card>
        )}
        {staff && (
          <Card
            title="Price sources"
            flush
            action={
              <DrawerButton label="Add a commodity" icon="plus" look="second small">
                <CommodityForm />
              </DrawerButton>
            }
          >
            {runs.length ? (
              <ul className="rows border-t border-line">
                {runs.map((r) => (
                  <li
                    key={r.source}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6"
                  >
                    <div>
                      <b>{r.source}</b>
                      <p className="meta">
                        {r.ok ? "Checked" : `${r.message.replace("Not connected: no", "No")}. Checked`} {when(r.ranAt)}
                      </p>
                    </div>
                    <Chip tone={r.ok ? "good" : "plain"} icon={r.ok ? "check" : "info"}>
                      {r.ok ? "Working" : r.message.startsWith("Not connected") ? "Not connected" : "Not working"}
                    </Chip>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon="refresh" title="No source has been checked yet" />
            )}
          </Card>
        )}
      </div>
    </>
  );
}
