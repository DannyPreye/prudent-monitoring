"use client";
import { useState } from "react";
import { day, money } from "@/lib/format";

type Point = { at: string; value: number };
/** Round numbers around the data, so the axis reads easily. */
function scale(lo: number, hi: number) {
  const raw = (hi - lo || hi || 1) / 4,
    ten = 10 ** Math.floor(Math.log10(raw)),
    step = [1, 2, 2.5, 5, 10].map((m) => m * ten).find((s) => s >= raw)!;
  const from = Math.floor(lo / step) * step,
    to = Math.ceil(hi / step) * step;
  return { from, to, ticks: Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step) };
}

export function PriceChart({
  points,
  refs = [],
  currency,
  hue,
  name,
}: {
  points: Point[];
  refs?: { label: string; value: number }[];
  currency: string;
  hue: string;
  name: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const times = points.map((p) => Date.parse(p.at)),
    first = times[0],
    last = times[times.length - 1],
    all = [...points, ...refs].map((p) => p.value);
  const { from, to, ticks } = scale(Math.min(...all), Math.max(...all));
  const x = (i: number) => ((times[i] - first) / (last - first || 1)) * 100,
    y = (v: number) => (1 - (v - from) / (to - from || 1)) * 100;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(p.value).toFixed(2)}`).join("");
  const nearest = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(),
      t = first + ((e.clientX - box.left) / box.width) * (last - first);
    setAt(times.reduce((best, v, i) => (Math.abs(v - t) < Math.abs(times[best] - t) ? i : best), 0));
  };
  const keys = (e: React.KeyboardEvent) => {
    const now = at ?? points.length - 1,
      to =
        e.key === "ArrowLeft"
          ? now - 1
          : e.key === "ArrowRight"
            ? now + 1
            : e.key === "Home"
              ? 0
              : e.key === "End"
                ? points.length - 1
                : null;
    if (to == null) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(points.length - 1, to)));
  };
  const spot = at ?? points.length - 1,
    close = refs.length === 2 && Math.abs(y(refs[0].value) - y(refs[1].value)) < 12;
  return (
    <figure className="min-w-0">
      <div className="flex gap-2.5">
        <div className="relative h-52 w-[66px] shrink-0 text-right text-xs text-soft tabular-nums" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {money(t, currency)}
            </span>
          ))}
        </div>
        <div
          className="relative h-52 min-w-0 flex-1 touch-pan-y rounded-sm"
          role="slider"
          tabIndex={0}
          aria-label={`${name} price over time. Use the arrow keys to read each day.`}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={spot}
          aria-valuetext={`${day(points[spot].at)}, ${money(points[spot].value, currency)} a tonne`}
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={keys}
        >
          {ticks.map((t) => (
            <span key={t} className="absolute inset-x-0 h-px bg-line" style={{ top: `${y(t)}%` }} />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden
          >
            <path d={`${line}L100 100L0 100Z`} fill={hue} opacity="0.09" />
            <path
              d={line}
              fill="none"
              stroke={hue}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {refs.map((r) => (
              <path
                key={r.label}
                d={`M0 ${y(r.value)}H100`}
                stroke="var(--color-soft)"
                strokeWidth="1.5"
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {refs.map((r, i) => (
            <span
              key={r.label}
              className="absolute -translate-y-[115%] rounded bg-white/90 px-1.5 text-xs font-[570] text-soft"
              style={{ top: `${y(r.value)}%`, left: close && i ? "44%" : 0 }}
            >
              {r.label} {money(r.value, currency)}
            </span>
          ))}
          {at != null && <span className="absolute inset-y-0 w-px bg-edge" style={{ left: `${x(at)}%` }} />}
          <span
            className="absolute size-3 -translate-1/2 rounded-full ring-2 ring-white"
            style={{ left: `${x(spot)}%`, top: `${y(points[spot].value)}%`, background: hue }}
          />
          {at != null && (
            <span
              className="pointer-events-none absolute top-1 z-10 rounded-lg bg-rail px-3 py-1.5 text-sm whitespace-nowrap text-white shadow-float"
              style={x(at) > 55 ? { right: `calc(${100 - x(at)}% + 12px)` } : { left: `calc(${x(at)}% + 12px)` }}
            >
              <b className="block">{money(points[at].value, currency)}</b>
              <span className="text-rail-text">{day(points[at].at)}</span>
            </span>
          )}
        </div>
      </div>
      <figcaption className="mt-2 flex justify-between pl-[76px] text-xs text-soft">
        <span>{day(points[0].at)}</span>
        <span>{day(points[points.length - 1].at)}</span>
      </figcaption>
      <details className="mt-3 text-sm">
        <summary className="link w-fit cursor-pointer">See the figures as a table</summary>
        <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-line">
          <table className="w-full tabular-nums">
            <thead className="sticky top-0 bg-sunk text-left">
              <tr>
                <th className="px-3 py-2 font-[590]">Day</th>
                <th className="px-3 py-2 text-right font-[590]">A tonne</th>
              </tr>
            </thead>
            <tbody className="rows">
              {[...points].reverse().map((p) => (
                <tr key={p.at}>
                  <td className="px-3 py-1.5">{day(p.at)}</td>
                  <td className="px-3 py-1.5 text-right">{money(p.value, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
