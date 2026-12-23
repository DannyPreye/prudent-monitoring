/** Shows the latest emails written by a local run. */
import { existsSync, readFileSync } from "node:fs";
try { process.loadEnvFile(".env.local"); } catch {}
const file = process.env.EMAIL_OUTBOX;
if (!file || !existsSync(file)) console.log("No local emails yet.");
else for (const l of readFileSync(file, "utf8").trim().split("\n").slice(-3)) { const m = JSON.parse(l); console.log(`\nTo ${m.to}: ${m.subject}\n${m.url ?? m.text}`); }
