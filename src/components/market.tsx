import { day, money, naira, when } from "@/lib/format";
import type { Market } from "@/server/read";

/** Where the market sits between what was paid and what is hoped for. */
export function PriceRuler({ buy, sell, market }: { buy: number; sell: number; market: number }) {
  const all = [buy, sell, market], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const at = (n: number) => 6 + ((n - lo) / span) * 88;
  const side = (n: number) => (at(n) < 22 ? " l" : at(n) > 78 ? " r" : "");
  const mark = (label: string, n: number, where: string) => <div className={`mark ${where}${side(n)}`} style={{ left: `${at(n)}%` }}><b>{naira(n)}</b>{label}</div>;
  return (
    <div className="ruler" role="img" aria-label={`Bought at ${naira(buy)}, market ${naira(market)}, plan to sell at ${naira(sell)}, per tonne`}>
      <div className="line" />{mark("Bought at", buy, "down")}{mark(at(sell) - at(buy) < 0 ? "Plan to sell" : "Plan to sell at", sell, Math.abs(at(sell) - at(buy)) < 34 ? "up" : "down")}
      <div className={`mark up${side(market)}`} style={{ left: `${at(market)}%`, color: "var(--verified)", ...(Math.abs(at(sell) - at(buy)) < 34 && Math.abs(at(sell) - at(market)) < 30 ? { bottom: 92, paddingBottom: 0 } : {}) }}><b>{naira(market)}</b>Market now</div>
    </div>
  );
}

export function Trend({ m }: { m: Market }) {
  const s = m.series;
  if (s.length < 5) return null;
  const v = s.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v), W = 600, H = 130;
  const x = (i: number) => (i / (s.length - 1)) * W, y = (n: number) => 8 + (1 - (n - lo) / (hi - lo || 1)) * (H - 16);
  const unit = m.latest!.perTonneCurrency;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="none" style={{ height: 130, display: "block", borderBottom: "1.5px solid var(--ink)" }} role="img" aria-label={`From ${money(v[0], unit)} to ${money(v[v.length - 1], unit)} per tonne. Low ${money(lo, unit)}, high ${money(hi, unit)}.`}>
        <path d={s.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join("")} fill="none" stroke="var(--verified)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="between small soft" style={{ marginTop: ".4rem" }}><span>{day(s[0].at)}</span><span>{day(s[s.length - 1].at)}</span></figcaption>
      <p className="small">Between {money(lo, unit)} and {money(hi, unit)} a tonne over this time.</p>
    </figure>
  );
}

export function PriceFacts({ m }: { m: Market }) {
  if (!m.latest) return <p className="empty">No price yet. We could not get one from a source we trust, so we are not showing a guess.</p>;
  const l = m.latest;
  return (
    <div>
      <p style={{ fontSize: "1.5rem", fontWeight: 640, lineHeight: 1.2 }}>{m.nairaPerTonne ? naira(m.nairaPerTonne * 100) : money(l.perTonne, l.perTonneCurrency)} <span className="small soft" style={{ fontWeight: 400 }}>per tonne</span></p>
      <p className="small" style={{ marginTop: ".5rem", display: "flex", gap: ".5rem", flexWrap: "wrap" }}>{m.stale && <span className="tag watch">Outdated</span>}{l.method === "manual" && <span className="tag old">Entered by hand</span>}{!m.commodity.comparable && <span className="tag old">Benchmark only</span>}</p>
      <dl className="facts small" style={{ marginTop: ".8rem" }}>
        <div><dt>Quoted as</dt><dd>{money(l.price, l.currency)} per {/^(mt|t|metric.ton)$/.test(l.unit) ? "tonne" : l.unit.replace("_", " ")}</dd></div>
        <div><dt>Source</dt><dd><a className="link" href={l.sourceUrl} target="_blank" rel="noreferrer">{l.source}</a></dd></div>
        <div><dt>Price date</dt><dd>{day(l.asOf)}</dd></div>
        <div><dt>Last updated</dt><dd>{when(l.fetchedAt)}</dd></div>
        {l.perTonneCurrency === "USD" && m.fx && <div><dt>Exchange rate</dt><dd>{money(m.fx.rate, "NGN")} to $1, {day(m.fx.asOf)}</dd></div>}
      </dl>
      {!m.commodity.comparable && <p className="small soft" style={{ marginTop: ".8rem" }}>This is the price of {m.commodity.benchmark.replace(/^R/, "r")}. The ore in this trade is worth much less, so we use it to follow the market, not to work out profit.</p>}
    </div>
  );
}
