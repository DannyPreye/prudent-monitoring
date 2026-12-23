import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

/** Local runs without Resend write emails to a file. Never on Vercel, where the links must only reach the mailbox. */
const outbox = () => (process.env.VERCEL ? undefined : process.env.EMAIL_OUTBOX || undefined);
const from = () => { const f = process.env.EMAIL_FROM?.trim() ?? ""; return !f || f.includes("<") ? f : `Prudent Monitoring <${f}>`; };
const resend = () => !!(process.env.RESEND_API_KEY && from());
/** Resend's shared sender, for trying things out. It only reaches the owner of the Resend account. */
export const testSender = () => resend() && /@resend\.dev>?$/i.test(from());
export const mailReady = () => resend() || !!outbox();
/** People confirm their email first, unless no email can reach them. Prudent is then told it is unconfirmed. */
export const mustConfirm = (p: { emailVerified: boolean; emailRefusedAt?: Date | null }) => mailReady() && !p.emailVerified && !p.emailRefusedAt;
export type Mail = { to: string; subject: string; lines: string[]; action?: { label: string; url: string }; after?: string };

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const asText = (m: Mail) => [...m.lines, ...(m.action ? [`${m.action.label}: ${m.action.url}`] : []), ...(m.after ? [m.after] : []), "Prudent Monitoring"].join("\n\n");
export const asHtml = (m: Mail) => `<div style="font:16px/1.5 Arial,sans-serif;color:#13211c;max-width:520px">${m.lines.map((l) => `<p>${esc(l)}</p>`).join("")}${m.action ? `<p><a href="${esc(m.action.url)}" style="display:inline-block;background:#13211c;color:#fff;padding:12px 18px;text-decoration:none;font-weight:bold">${esc(m.action.label)}</a></p>` : ""}${m.after ? `<p style="color:#4d5c56;font-size:14px">${esc(m.after)}</p>` : ""}<p style="color:#4d5c56;font-size:14px">Prudent Monitoring</p></div>`;

export type Sent = "sent" | "unreachable" | "failed";
/** "sent" only when the message was handed over. Failures are logged without the link or the address. */
export async function sendMail(m: Mail): Promise<Sent> {
  if (!resend()) {
    if (process.env.RESEND_API_KEY) console.warn("RESEND_API_KEY is set but EMAIL_FROM is not, so Resend is not used.");
    const file = outbox();
    if (!file) return "failed";
    try {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, `${JSON.stringify({ to: m.to, subject: m.subject, url: m.action?.url, text: asText(m) })}\n`);
      return "sent";
    } catch (e) { console.error("Email could not be written to the outbox", e instanceof Error ? e.name : ""); return "failed"; }
  }
  const body = JSON.stringify({ from: from(), to: [m.to], subject: m.subject, text: asText(m), html: asHtml(m) });
  // The same key on every try, so a lost reply cannot send the email twice.
  const headers = { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": randomUUID() };
  for (let tries = 1; ; tries++) {
    let why = "", again = true;
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers, body, signal: AbortSignal.timeout(5_000) });
      if (r.ok) return "sent";
      const { name = "" } = (await r.json().catch(() => ({}))) as { name?: string };
      if (r.status === 403 && name === "validation_error" && testSender()) { console.warn("Not emailed: Resend's test sender only reaches the owner of the Resend account.", m.subject); return "unreachable"; }
      why = `${r.status} ${name}`; again = r.status >= 500 || name === "rate_limit_exceeded" || name === "concurrent_idempotent_requests";
    } catch (e) { why = e instanceof Error ? e.name : "unknown"; }
    if (!again || tries === 3) { console.error("Email was not sent:", why, m.subject); return "failed"; }
    await new Promise((done) => setTimeout(done, 400 * tries));
  }
}

export const mails = {
  verify: (to: string, name: string, url: string): Mail => ({ to, subject: "Confirm your email", lines: [`Hello ${name},`, "Confirm this email address to carry on setting up your Prudent account."], action: { label: "Confirm my email", url }, after: "The link works once, for 24 hours. If you did not sign up, ignore this email." }),
  reset: (to: string, name: string, url: string): Mail => ({ to, subject: "Choose a new password", lines: [`Hello ${name},`, "Use this link to choose a new password for Prudent."], action: { label: "Choose a new password", url }, after: "The link works once, for 1 hour. If you did not ask for this, ignore this email and your password stays the same." }),
  invite: (to: string, name: string, url: string): Mail => ({ to, subject: "You are invited to Prudent Monitoring", lines: [`Hello ${name},`, "You have been invited to Prudent Monitoring. Choose a password to open your account."], action: { label: "Open my account", url }, after: "The link works once, for 3 days." }),
  changed: (to: string, name: string): Mail => ({ to, subject: "Your password was changed", lines: [`Hello ${name},`, "Your Prudent password was just changed, and other devices were signed out.", "If this was not you, use “Forgot your password?” on the sign-in page now and tell your Prudent contact."] }),
};
