const STEPS = [1, 2, 5];
/** The fewest tonnes one sack can stand for while the whole stack stays at 100 sacks or under. */
function sackSize(total: number) {
  if (total <= 20) return total <= 5 ? 0.1 : total <= 10 ? 0.2 : 0.5;
  for (let ten = 1; ; ten *= 10) for (const s of STEPS) if (total / (s * ten) <= 100) return s * ten;
}

export type Goods = { expectedTonnes: number; verifiedTonnes: number | null; dueTonnes: number; outstanding?: number };

/** Turns tonnes into sacks: counted, missing, and still to come. The dashboard and the emails draw the same ones. */
export function sacks({ expectedTonnes, verifiedTonnes, dueTonnes }: Goods) {
  const counted = verifiedTonnes ?? 0,
    size = sackSize(Math.max(expectedTonnes, counted));
  const total = Math.max(1, Math.ceil(Math.max(expectedTonnes, counted) / size - 1e-9));
  const full = Math.min(total, Math.round(counted / size));
  const short = verifiedTonnes == null ? 0 : Math.max(0, dueTonnes - counted);
  const missing = short ? Math.min(total - full, Math.max(1, Math.round(short / size))) : 0;
  return { size, total, full, missing };
}
