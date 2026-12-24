import { hueOf } from "@/components/emblem";
import { NoPrice, PriceBars, PriceHistory, PriceMeaning, PriceNow, PriceSource, usablePrice } from "@/components/price";
import { Card, LinkButton } from "@/components/ui";
import type { TransactionDetail } from "@/server/queries";

export function PricesTab({ t, staff }: { t: TransactionDetail; staff: boolean }) {
  const m = t.market,
    now = usablePrice(m),
    charted = m.series.length >= 5;
  const enter = staff && (
    <LinkButton href={`/market?do=enter&commodity=${m.commodity.id}`} second small icon="edit">
      Enter a price
    </LinkButton>
  );
  if (!m.latest)
    return (
      <Card title={m.commodity.name}>
        <NoPrice action={enter} />
      </Card>
    );
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid gap-5">
        <Card title={`${m.commodity.name} on the market`} action={(m.stale || m.latest.method === "manual") && enter}>
          <PriceNow m={m} />
          <div className="mt-6">
            {charted ? (
              <PriceHistory m={m} t={t} />
            ) : now && t.buyPerTonne ? (
              <PriceBars buy={t.buyPerTonne} sell={t.sellPerTonne} now={now} hue={hueOf(m.commodity.slug)} />
            ) : (
              <p className="text-soft">There are not enough past prices for a chart yet.</p>
            )}
          </div>
        </Card>
      </div>
      <div className="grid gap-5">
        <Card title="What it means for this trade">
          <PriceMeaning t={t} now={now} comparable={m.commodity.comparable} />
        </Card>
        <Card title="Where this price comes from">
          <PriceSource m={m} />
        </Card>
      </div>
    </div>
  );
}
