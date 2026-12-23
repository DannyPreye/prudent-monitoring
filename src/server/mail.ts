import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

/** Local runs write emails to a file. Never on Vercel, where the links must only reach the mailbox. */
const outbox = () => (process.env.VERCEL ? undefined : process.env.EMAIL_OUTBOX || undefined);
const resend = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const mailReady = () => resend() || !!outbox();
export type Mail = { to: string; subject: string; lines: string[]; action?: { label: string; url: string }; after?: string };

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const asText = (m: Mail) => [...m.lines, ...(m.action ? [`${m.action.label}: ${m.action.url}`] : []), ...(m.after ? [m.after] : []), "Prudent Monitoring"].join("\n\n");
export const asHtml = (m: Mail) => `<div style="font:16px/1.5 Arial,sans-serif;color:#13211c;max-width:520px">${m.lines.map((l) => `<p>${esc(l)}</p>`).join("")}${m.action ? `<p><a href="${esc(m.action.url)}" style="display:inline-block;background:#13211c;color:#fff;padding:12px 18px;text-decoration:none;font-weight:bold">${esc(m.action.label)}</a></p>` : ""}${m.after ? `<p style="color:#4d5c56;font-size:14px">${esc(m.after)}</p>` : ""}<p style="color:#4d5c56;font-size:14px">Prudent Monitoring</p></div>`;

/** True only when the message was handed over. Failures are logged without the link. */
export async function sendMail(m: Mail): Promise<boolean> {
  try {
    const file = outbox();
    if (!resend() && file) {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, `${JSON.stringify({ to: m.to, subject: m.subject, url: m.action?.url, text: asText(m) })}\n`);
      return true;
    }
    if (!resend()) return false;
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject, text: asText(m), html: asHtml(m) }), signal: AbortSignal.timeout(10_000) });
    if (!r.ok) console.error("Email was not accepted", r.status, m.subject);
    return r.ok;
  } catch (e) { console.error("Email failed", m.subject, e instanceof Error ? e.name : ""); return false; }
}

export const mails = {
  verify: (to: string, name: string, url: string): Mail => ({ to, subject: "Confirm your email", lines: [`Hello ${name},`, "Confirm this email address to carry on setting up your Prudent account."], action: { label: "Confirm my email", url }, after: "The link works once, for 24 hours. If you did not sign up, ignore this email." }),
  reset: (to: string, name: string, url: string): Mail => ({ to, subject: "Choose a new password", lines: [`Hello ${name},`, "Use this link to choose a new password for Prudent."], action: { label: "Choose a new password", url }, after: "The link works once, for 1 hour. If you did not ask for this, ignore this email and your password stays the same." }),
  invite: (to: string, name: string, url: string): Mail => ({ to, subject: "You are invited to Prudent Monitoring", lines: [`Hello ${name},`, "You have been invited to Prudent Monitoring. Choose a password to open your account."], action: { label: "Open my account", url }, after: "The link works once, for 3 days." }),
  changed: (to: string, name: string): Mail => ({ to, subject: "Your password was changed", lines: [`Hello ${name},`, "Your Prudent password was just changed, and other devices were signed out.", "If this was not you, use “Forgot your password?” on the sign-in page now and tell your Prudent contact."] }),
};
