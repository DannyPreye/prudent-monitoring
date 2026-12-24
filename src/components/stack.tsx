import { useId } from "react";
import { shortfallPct } from "@/lib/calc";
import { day, pct, tonnesText } from "@/lib/format";
import { sacks, type Goods } from "@/lib/sacks";

const W = 24,
  H = 14,
  GAP = 2;
function Wall({
  goods,
  cols,
  className = "",
  still,
}: {
  goods: Goods;
  cols: number;
  className?: string;
  still?: boolean;
}) {
  const id = useId(),
    { total, full, missing } = sacks(goods),
    rows = Math.ceil(total / cols);
  return (
    <svg
      viewBox={`0 0 ${cols * (W + GAP) + (rows > 1 ? (W + GAP) / 2 : 0) - GAP} ${rows * (H + GAP) - GAP}`}
      className={`block w-full ${className}`}
      aria-hidden
    >
      <defs>
        <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <rect width="6" height="6" fill="var(--sack-gap)" />
          <rect width="6" height="1.7" fill="var(--sack-gap-line)" />
        </pattern>
      </defs>
      {Array.from({ length: total }, (_, i) => {
        // Laid like real sacks: from the floor up, each layer half a sack across.
        const row = Math.floor(i / cols),
          x = (i % cols) * (W + GAP) + (row % 2 ? (W + GAP) / 2 : 0),
          y = (rows - 1 - row) * (H + GAP);
        const counted = i < full,
          gone = !counted && i < full + missing;
        return (
          <g
            key={i}
            className={still ? undefined : "sack"}
            style={still ? undefined : { animationDelay: `${i * 5}ms` }}
          >
            <rect
              x={x + (gone ? 0.5 : 0)}
              y={y + (gone ? 0.5 : 0)}
              width={W - (gone ? 1 : 0)}
              height={H - (gone ? 1 : 0)}
              rx="5"
              fill={counted ? "var(--sack-in)" : gone ? `url(#${id})` : "var(--sack-due)"}
              stroke={gone ? "var(--sack-gap-line)" : "none"}
            />
            {counted && (
              <path
                d={`M${x + W - 5.5} ${y + 3.5}v${H - 7}`}
                stroke="var(--sack-seam)"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The product's one picture: what was agreed, as sacks, with only what Prudent counted filled in. */
export function Stack({ goods, still, small }: { goods: Goods; still?: boolean; small?: boolean }) {
  const { verifiedTonnes: counted, dueTonnes, expectedTonnes } = goods;
  const label =
    counted == null
      ? `Nothing counted yet of ${tonnesText(expectedTonnes)} agreed`
      : `${tonnesText(counted)} counted of ${tonnesText(expectedTonnes)} agreed${dueTonnes > counted ? `, ${tonnesText(dueTonnes - counted)} missing` : ""}`;
  return (
    <div role="img" aria-label={label}>
      <Wall goods={goods} cols={20} still={still} className={small ? "" : "hidden sm:block"} />
      {!small && <Wall goods={goods} cols={10} still={still} className="sm:hidden" />}
    </div>
  );
}

export function StackKey({ goods }: { goods: Goods }) {
  const { size, missing, total, full } = sacks(goods);
  const swatch = (style: React.CSSProperties) => <i className="inline-block h-3 w-5 rounded-[4px]" style={style} />;
  return (
    <ul className="meta flex flex-wrap gap-x-5 gap-y-1.5">
      <li className="flex items-center gap-2">{swatch({ background: "var(--sack-in)" })}Counted</li>
      {missing > 0 && (
        <li className="flex items-center gap-2">
          {swatch({ background: "var(--hatch)", boxShadow: "inset 0 0 0 1px var(--sack-gap-line)" })}Missing
        </li>
      )}
      {full + missing < total && (
        <li className="flex items-center gap-2">
          {swatch({ background: "var(--sack-due)" })}
          {goods.outstanding === 0 ? "Not counted" : "Still to come"}
        </li>
      )}
      <li>One sack is {size === 1 ? "1 tonne" : `${size} tonnes`}</li>
    </ul>
  );
}

/** What the last count means, in words. */
export function countNote(t: Goods & { countedOn: string | null }) {
  if (t.verifiedTonnes == null || !t.countedOn)
    return t.outstanding === 0 ? "No count was published" : "No count has been published yet";
  const short = shortfallPct(t.dueTonnes, t.verifiedTonnes);
  return short
    ? `${pct(short)} short of what was due on ${day(t.countedOn)}`
    : `On plan at the count on ${day(t.countedOn)}`;
}
