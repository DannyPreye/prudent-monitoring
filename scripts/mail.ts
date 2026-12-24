/**
 * `pnpm run mail`                  shows the latest emails written by a local run.
 * `pnpm run mail preview`          writes one of every email to .mail, to open in a browser.
 * `pnpm run mail you@example.com`  sends a real test through Resend.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { mails } from "../src/emails";
import { samples } from "../src/emails/samples";
import { sendMail, written } from "../src/server/mail";

const ANSWERS = {
  sent: "Resend accepted it. Check the inbox, and the spam folder.",
  unreachable:
    "Refused. The onboarding@resend.dev sender only reaches your own Resend account email. To reach anyone else, verify a domain at Resend and use an address on it.",
  failed: "Not sent. The reason is above.",
};

/** Every email at desktop and phone width, on one page. */
async function preview() {
  mkdirSync(".mail", { recursive: true });
  const parts: string[] = [];
  for (const [name, mail] of Object.entries(samples())) {
    const { html, text } = await written(mail);
    writeFileSync(`.mail/${name}.html`, html);
    writeFileSync(`.mail/${name}.txt`, text);
    parts.push(
      `<section><h2>${mail.subject}</h2><p><a href="${name}.html">On its own</a> <a href="${name}.txt">Plain text</a></p><iframe title="${name}, desktop" src="${name}.html" width="680"></iframe> <iframe title="${name}, phone" src="${name}.html" width="375"></iframe></section>`,
    );
  }
  writeFileSync(
    ".mail/index.html",
    `<!doctype html><meta charset="utf-8"><title>Prudent emails</title><style>body{font:16px/1.5 system-ui;margin:32px;background:#fff;color:#14211b}iframe{height:860px;border:1px solid #c8d2c8;border-radius:12px;vertical-align:top}section{margin-bottom:56px}a{color:#0f5c42;margin-right:14px}</style><h1>Every email Prudent sends</h1>${parts.join("\n")}`,
  );
  console.log(`${parts.length} emails written. Open ${resolve(".mail/index.html")}`);
}

function latest(file?: string) {
  if (!file || !existsSync(file)) return console.log("No local emails yet.");
  for (const line of readFileSync(file, "utf8").trim().split("\n").slice(-3)) {
    const m = JSON.parse(line);
    console.log(`\nTo ${m.to}: ${m.subject}\n${m.url ?? m.text}`);
  }
}

async function main(what?: string) {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
  if (what === "preview") return preview();
  if (!what) return latest(process.env.EMAIL_OUTBOX);
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
    return console.log("Set RESEND_API_KEY and EMAIL_FROM in .env.local first.");
  console.log(ANSWERS[await sendMail(mails.working(what))]);
}
void main(process.argv[2]);
