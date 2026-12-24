import { naira, tonnesText } from "@/lib/format";

/** Reads "₦50,000,000" as 50000000. Not a number until something has been typed. */
export const typedNumber = (typed?: string) => (typed?.trim() ? Number(typed.replace(/[₦,\s]/g, "")) : NaN);
const over = (typed: string, least: number, say: (n: number) => string) => (typedNumber(typed) >= least ? say(typedNumber(typed)) : null);

/** "50000000" becomes "₦50m", so a missing or extra zero is easy to spot. */
export const echo = {
  naira: (typed: string) => over(typed, 1000, (n) => naira(n * 100)),
  perTonne: (typed: string) => over(typed, 1000, (n) => `${naira(n * 100)} a tonne`),
  tonnes: (typed: string) => over(typed, 1000, tonnesText),
};
export type Amount = keyof typeof echo;

/** Adds commas once someone leaves the field. Anything that is not a number is left as typed. */
export function grouped(typed: string) {
  const n = typedNumber(typed);
  return Number.isFinite(n) ? new Intl.NumberFormat("en-NG", { maximumFractionDigits: 3 }).format(n) : typed;
}
