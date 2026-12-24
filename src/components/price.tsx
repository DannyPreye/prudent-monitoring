import { change, margin, priceExposure } from "@/lib/calc";
import { day, money, naira, over, pct, tonnesText, when } from "@/lib/format";
import type { Market } from "@/server/read";
import { hueOf } from "./emblem";
import { PriceChart } from "./price-chart";
import { Chip, Empty, Facts } from "./ui";

/** Today's price in kobo per tonne, or null when it should not be used to judge a trade. */
export const usablePrice = (m: Market) =>
  m.commodity.comparable && m.nairaPerTonne && !m.stale ? Math.round(m.nairaPerTonne * 100) : null;
const unit = (u: string) => (/^(mt|t|metric.ton)$/.test(u) ? "tonne" : u.replace("_", " "));

export function PriceNow({ m, small }: { m: Market; small?: boolean }) {
  if (!m.latest) return null;
  const moved = change(m.series, 30);
  return (
    <div>
      <p>
        <span className={`figure ${small ? "text-xl" : "text-[1.75rem]"}`}>
          {m.nairaPerTonne ? naira(m.nairaPerTonne * 100) : money(m.latest.perTonne, m.latest.perTonneCurrency)}
        </span>{" "}
        <span className="text-soft">a tonne</span>
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-2">
        {m.stale && (
          <Chip tone="risk" icon="clock">
            Outdated, {day(m.latest.asOf)}
          </Chip>
        )}
        {moved && (
          <Chip icon="chart">
            {moved.pct === 0 ? "No change" : `${moved.pct > 0 ? "Up" : "Down"} ${pct(Math.abs(moved.pct))}`}{" "}
            {over(moved)}
          </Chip>
        )}
        {m.latest.method === "manual" && <Chip icon="edit">Entered by hand</Chip>}
        {!m.commodity.comparable && <Chip icon="info">Benchmark only</Chip>}
      </p>
    </div>
  );
}

export function NoPrice({ action }: { action?: React.ReactNode }) {
  return (
    <Empty icon="chart" title="No price yet" action={action}>
      We could not get one from a source we trust, so we are not showing a guess.
    </Empty>
  );
}

/** Where the price came from, in what currency and unit, and how fresh it is. */
export function PriceSource({ m }: { m: Market }) {
  const l = m.latest;
  if (!l) return null;
  return (
    <>
      <Facts
        className="text-sm"
        items={[
          ["Quoted as", `${money(l.price, l.currency)} per ${unit(l.unit)}`],
          [
            "Source",
            <a key="s" className="link" href={l.sourceUrl} target="_blank" rel="noreferrer">
              {l.source}
            </a>,
          ],
          ["Price date", day(l.asOf)],
          ["Last updated", when(l.fetchedAt)],
          l.perTonneCurrency === "USD" &&
            !!m.fx && ["Exchange rate", `${money(m.fx.rate, "NGN")} to $1, ${day(m.fx.asOf)}`],
        ]}
      />
      {!m.commodity.comparable && (
        <p className="meta prose-width mt-3">
          This is the price of {m.commodity.benchmark.replace(/^R/, "r")}. The ore in this trade is worth much less, so
          we use it to follow the market, not to work out profit.
        </p>
      )}
    </>
  );
}

export function PriceHistory({ m, t }: { m: Market; t?: { buyPerTonne: number | null; sellPerTonne: number | null } }) {
  if (!m.latest || m.series.length < 5) return null;
  const dollars = m.latest.perTonneCurrency === "USD",
    rate = dollars ? m.fx?.rate : 1,
    inNaira = !!rate;
  const refs =
    t && inNaira && m.commodity.comparable
      ? [
          t.buyPerTonne ? { label: "Bought at", value: t.buyPerTonne / 100 } : null,
          t.sellPerTonne ? { label: "Plan to sell at", value: t.sellPerTonne / 100 } : null,
        ].filter((r) => r !== null)
      : [];
  return (
    <div>
      <PriceChart
        name={m.commodity.name}
        hue={hueOf(m.commodity.slug)}
        currency={inNaira ? "NGN" : "USD"}
        refs={refs}
        points={m.series.map((p) => ({ at: p.at.toISOString(), value: p.value * (rate ?? 1) }))}
      />
      {dollars && inNaira && (
        <p className="meta mt-3">
          Past prices are shown in naira at the latest exchange rate, so the line follows the market and not the naira.
        </p>
      )}
    </div>
  );
}

/** Three prices from the same starting line: what was paid, what is hoped for, and what the market pays today. */
export function PriceBars({ buy, sell, now, hue }: { buy: number; sell: number | null; now: number; hue: string }) {
  const rows = [
    { label: "Bought at", v: buy, hue: "var(--color-line-strong)" },
    ...(sell ? [{ label: "Plan to sell at", v: sell, hue: "var(--color-line-strong)" }] : []),
    { label: "Market now", v: now, hue },
  ];
  const top = Math.max(...rows.map((r) => r.v));
  return (
    <dl className="grid gap-3">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-3">
          <dt className="text-sm text-soft">{r.label}</dt>
          <dd className="flex items-center gap-2.5">
            <i
              className="h-5 rounded-r-[5px]"
              style={{ width: `${(r.v / top) * 72}%`, background: r.hue }}
              aria-hidden
            />
            <span className="font-[590] whitespace-nowrap tabular-nums">{naira(r.v)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

type Trade = {
  buyPerTonne: number | null;
  sellPerTonne: number | null;
  verifiedTonnes: number | null;
  expectedTonnes: number;
};
/** What the market means for this trade: its margin, and how far the price can move against it. */
export function PriceMeaning({ t, now, comparable }: { t: Trade; now: number | null; comparable: boolean }) {
  if (!t.buyPerTonne) return <p className="text-soft">Add the buying price to the agreement to see margins here.</p>;
  const plan = t.sellPerTonne ? margin(t.buyPerTonne, t.sellPerTonne) : null,
    real = now ? margin(t.buyPerTonne, now) : null;
  const tonnes = t.verifiedTonnes || t.expectedTonnes,
    risk = now ? priceExposure(tonnes, t.buyPerTonne, now) : null,
    on = `${tonnesText(tonnes)} ${t.verifiedTonnes ? "counted" : "agreed"}`;
  return (
    <>
      <Facts
        items={[
          !!plan && ["Planned margin", `${naira(plan.perTonne)} a tonne (${pct(plan.pct)})`],
          !!real && [
            "Margin if sold now",
            <span key="m" className={real.perTonne < 0 ? "text-risk" : ""}>
              {naira(real.perTonne)} a tonne ({pct(real.pct)})
            </span>,
          ],
          !!risk && [`Value of the ${on}`, naira(risk.value)],
          !!risk && [
            `Profit on the ${on}`,
            <span key="p" className={risk.profit < 0 ? "text-risk" : ""}>
              {naira(risk.profit)}
            </span>,
          ],
          !!risk && ["If the price falls 10%", `${naira(risk.tenPctFall)} less`],
        ]}
      />
      {risk && (
        <p className={`say mt-4 ${risk.cushionPct < 0 ? "bad" : risk.cushionPct < 10 ? "wait" : ""}`}>
          {risk.cushionPct < 0
            ? "Selling today would not cover what the goods cost."
            : `The price can fall ${pct(risk.cushionPct)} before a sale only covers what the goods cost.`}
        </p>
      )}
      <p className="meta mt-3">
        {now
          ? "Before storage, transport and finance costs."
          : comparable
            ? "The latest price is out of date, so today’s margin is not shown."
            : "The market price is for a refined product, not this ore, so today’s margin is not shown."}
      </p>
    </>
  );
}
