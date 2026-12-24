import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import type { ReactElement } from "react";
import { render, toPlainText } from "react-email";

/** Local runs without Resend write emails to a file. Never on Vercel, where the links must only reach the mailbox. */
const outbox = () => (process.env.VERCEL ? undefined : process.env.EMAIL_OUTBOX || undefined);
const from = () => {
  const f = process.env.EMAIL_FROM?.trim() ?? "";
  return !f || f.includes("<") ? f : `Prudent Monitoring <${f}>`;
};
const resend = () => !!(process.env.RESEND_API_KEY && from());
/** Resend's shared sender, for trying things out. It only reaches the owner of the Resend account. */
export const testSender = () => resend() && /@resend\.dev>?$/i.test(from());
export const mailReady = () => resend() || !!outbox();
/** People confirm their email first, unless no email can reach them. Prudent is then told it is unconfirmed. */
export const mustConfirm = (p: { emailVerified: boolean; emailRefusedAt?: Date | null }) =>
  mailReady() && !p.emailVerified && !p.emailRefusedAt;
/** Names set aside for examples. Nobody can receive email at one, and trying harms the sender's reputation. */
const madeUp = (email: string) => /@(?:.+\.)?(?:example|test|invalid|localhost|example\.(?:com|net|org))$/i.test(email);

export type Mail = {
  /** Which email it is. The only thing about it that is ever logged. */
  kind: string;
  to: string;
  subject: string;
  body: ReactElement;
  /** The page it asks people to open. Local runs and tests read it from the outbox. */
  url?: string;
};
const asWritten = ["h1", "h2"].map((selector) => ({ selector, options: { uppercase: false } }));
const facts = {
  selector: '[data-text-format="dataTable"]',
  format: "dataTable",
  options: { uppercaseHeaderCells: false, colSpacing: 2 },
};
/** The email twice over: as people see it, and as plain text for programs that show or prefer that. */
export async function written(m: Mail) {
  const html = await render(m.body);
  return { html, text: toPlainText(html, { selectors: [...asWritten, facts] }).trim() };
}

export type Sent = "sent" | "unreachable" | "failed";
/** "sent" only when the message was handed over. Failures are logged without the link, the address or the subject. */
export async function sendMail(m: Mail): Promise<Sent> {
  if (!resend() && process.env.RESEND_API_KEY)
    console.warn("RESEND_API_KEY is set but EMAIL_FROM is not, so Resend is not used.");
  const file = resend() ? undefined : outbox();
  if (!resend() && !file) return "failed";
  if (!file && madeUp(m.to)) return "unreachable";
  let body: string;
  try {
    const { html, text } = await written(m);
    if (file) {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, `${JSON.stringify({ to: m.to, subject: m.subject, url: m.url, text, html })}\n`);
      return "sent";
    }
    body = JSON.stringify({ from: from(), to: [m.to], subject: m.subject, text, html });
  } catch (e) {
    console.error("Email could not be written:", e instanceof Error ? e.name : "unknown", m.kind);
    return "failed";
  }
  // The same key on every try, so a lost reply cannot send the email twice.
  const headers = {
    Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
    "Content-Type": "application/json",
    "Idempotency-Key": randomUUID(),
  };
  for (let tries = 1; ; tries++) {
    let why = "",
      again = true;
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(5_000),
      });
      if (r.ok) return "sent";
      const { name = "" } = (await r.json().catch(() => ({}))) as { name?: string };
      if (r.status === 403 && name === "validation_error" && testSender()) {
        console.warn("Not emailed: Resend's test sender only reaches the owner of the Resend account.", m.kind);
        return "unreachable";
      }
      why = `${r.status} ${name}`;
      again = r.status >= 500 || name === "rate_limit_exceeded" || name === "concurrent_idempotent_requests";
    } catch (e) {
      why = e instanceof Error ? e.name : "unknown";
    }
    if (!again || tries === 3) {
      console.error("Email was not sent:", why, m.kind);
      return "failed";
    }
    await new Promise((done) => setTimeout(done, 400 * tries));
  }
}
