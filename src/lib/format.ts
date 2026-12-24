const nf = (max: number) => new Intl.NumberFormat("en-NG", { maximumFractionDigits: max });
const minus = (n: number) => (n < 0 ? "−" : "");

/** Compact for headlines: ₦130m, ₦1.25bn. */
export function naira(kobo: number) {
  const n = Math.abs(kobo / 100),
    sign = minus(kobo);
  if (n >= 1e9) return `${sign}₦${nf(2).format(n / 1e9)}bn`;
  if (n >= 1e6) return `${sign}₦${nf(2).format(n / 1e6)}m`;
  return `${sign}₦${nf(0).format(n)}`;
}
export const nairaFull = (kobo: number) => `₦${nf(2).format(kobo / 100)}`;
/** The space never breaks, so a number stays with its unit. */
export const tonnesText = (t: number) => `${nf(3).format(t)}\u00A0t`;
/** The line under a form that has mistakes in it. */
export const inRed = (n: number) => `Check the ${n === 1 ? "answer" : `${n} answers`} marked in red.`;
export const pct = (n: number) => `${minus(n)}${nf(1).format(Math.abs(n))}%`;
export const money = (n: number, currency: string) =>
  currency === "NGN"
    ? `₦${nf(0).format(n)}`
    : currency === "USD"
      ? `$${nf(2).format(n)}`
      : currency === "USX"
        ? `${nf(2).format(n)}¢`
        : `${nf(2).format(n)} ${currency}`;

const TZ = "Africa/Lagos";
/** Plain dates ("2026-12-23") must not shift across time zones. */
const asDate = (d: Date | string) => (typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d);
export const day = (d: Date | string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(asDate(d));
export const dayShort = (d: Date | string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: TZ }).format(asDate(d));
export const when = (d: Date | string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(asDate(d));
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const weekday = (d: Date | string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(asDate(d));
/** Whole days from today to a plain date. Negative once it has passed. */
export const daysTo = (d: string, from = today()) =>
  Math.round((asDate(d).getTime() - asDate(from).getTime()) / 86_400_000);
/** "in 7 days", "today", "3 days ago". Months once it is far away. */
export function inDays(d: string, from = today()) {
  const n = daysTo(d, from),
    far = Math.abs(n) > 60,
    size = far ? Math.round(Math.abs(n) / 30.4) : Math.abs(n);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  const span = plural(size, far ? "month" : "day");
  return n > 0 ? `in ${span}` : `${span} ago`;
}
/** How long a price change covers: "in 30 days", or "since 23 Dec 2026" when the prices do not go back that far. */
export const over = (c: { days: number; since: Date | null }) =>
  c.since ? `since ${day(c.since)}` : `in ${c.days} days`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
