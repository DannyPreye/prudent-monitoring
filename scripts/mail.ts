/** `pnpm run mail` shows the latest emails written by a local run. `pnpm run mail you@example.com` sends a real test through Resend. */
import { existsSync, readFileSync } from "node:fs";
import { sendMail } from "../src/server/mail";
try { process.loadEnvFile(".env.local"); } catch {}
const file = process.env.EMAIL_OUTBOX, to = process.argv[2];
if (to && !(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)) console.log("Set RESEND_API_KEY and EMAIL_FROM in .env.local first.");
else if (to) void sendMail({ to, subject: "Email is working", lines: ["Hello,", "This is a test from Prudent. If you can read it, email is set up."] }).then((sent) => console.log({ sent: "Resend accepted it. Check the inbox, and the spam folder.", unreachable: "Refused. The onboarding@resend.dev sender only reaches your own Resend account email. To reach anyone else, verify a domain at Resend and use an address on it.", failed: "Not sent. The reason is above." }[sent]));
else if (!file || !existsSync(file)) console.log("No local emails yet.");
else for (const l of readFileSync(file, "utf8").trim().split("\n").slice(-3)) { const m = JSON.parse(l); console.log(`\nTo ${m.to}: ${m.subject}\n${m.url ?? m.text}`); }
