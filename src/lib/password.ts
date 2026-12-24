export const MIN_PASSWORD = 12,
  MAX_PASSWORD = 128;
const COMMON =
  /password|passw0rd|p@ssw(o|0)rd|qwerty(uiop)?|qwertz(uiop)?|azerty(uiop)?|asdf(ghjkl)?|zxcv(bnm)?|letmein|welcome|admin|iloveyou|football|liverpool|arsenal|chelsea|nigeria|prudent|abc123|monkey|dragon/g;
/** Drops the parts a guesser tries first: common words, runs such as 1234 or abcd, and repeated characters. */
function useful(p: string, known: string[]) {
  let t = p.toLowerCase();
  for (const k of known) if (k.length > 2) t = t.replaceAll(k.toLowerCase(), "");
  t = t.replace(COMMON, "");
  let out = "",
    step = NaN;
  for (let i = 0; i < t.length; i++) {
    const d = i ? t.charCodeAt(i) - t.charCodeAt(i - 1) : NaN;
    if (!(Math.abs(d) <= 1 && d === step)) out += t[i];
    step = d;
  }
  return out;
}
/** The words a person's own name and email give away. */
export const ownWords = (name: string, email: string) => [email, email.split("@")[0], ...name.split(/\s+/)];
export type Strength = { level: 0 | 1 | 2 | 3; label: string; tip: string };
/** Level 0 is refused by the server. The rest is advice. `known` is the person's own name and email. */
export function strength(p: string, known: string[] = []): Strength {
  const short = MIN_PASSWORD - p.length;
  if (short > 0)
    return { level: 0, label: "Too short", tip: `${short} more ${short === 1 ? "character" : "characters"} needed.` };
  const core = useful(p, known),
    kinds = new Set(core).size;
  if (core.length < 8 || kinds < 5)
    return { level: 0, label: "Too easy to guess", tip: "Avoid common words, runs like 1234 and your own name." };
  const types = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length,
    score = core.length + kinds / 2 + types * 1.5;
  if (score < 22) return { level: 1, label: "Fair", tip: "Add another word to make it stronger." };
  if (score < 27) return { level: 2, label: "Good", tip: "One more word would make it strong." };
  return { level: 3, label: "Strong", tip: "This would be very hard to guess." };
}
