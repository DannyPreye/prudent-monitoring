# Prudent Monitoring

Independent monitoring of financed trade. Prudent counts what an investee has actually done, compares it with what was agreed, and shows both sides the gap.

One idea runs through the interface: **the box is what was agreed, solid is what Prudent has verified, hatching is what is missing.**

## Run it

Needs Node 22+ and pnpm. No database to install: without `DATABASE_URL` it uses an embedded Postgres in `.data/pg`.

```bash
pnpm install
cp .env.example .env.local   # set BETTER_AUTH_SECRET and DEMO_PASSWORD
pnpm run setup               # tables, sample data, first prices
pnpm dev -p 3210
```

Checks: `pnpm typecheck`, `pnpm test`, and `pnpm build && pnpm test:e2e` (first run `pnpm exec playwright install chromium`, or set `E2E_BROWSER` to an installed browser).

## Accounts

All use `DEMO_PASSWORD`. The sign-in page also offers one-click access when `SHOW_DEMO_LOGINS=1`.

| Email | Role |
|---|---|
| desk@prudent.example | Prudent |
| team@investor-a.example, team@investor-b.example | Investors |
| office@alpha.example, office@horizon.example, office@meridian.example | Investees |

The demo Prudent account is an admin, so reviewers can invite people under **People**. While `SHOW_DEMO_LOGINS=1`, the six shared accounts cannot be switched off or have their passwords changed. Anyone using the demo can create accounts, so start with a fresh database before any real use.

### How accounts work

- Nobody can register. An admin makes a one-time link (3 days to join, 1 hour for a new password) and sends it themselves; the app does not send email.
- Role and business come from the invitation, never from the form. Only a hash of each link is stored.
- Five wrong passwords for one email from one address pauses sign-in for 15 minutes, with wider limits per address and per account. Counts live in the database, so they hold across servers.
- Sessions last 12 hours and extend while in use. Switching an account off, or setting a new password, ends them at once.
- Every account change is in the audit trail.

## How it is built

Next.js (App Router), TypeScript, Postgres with Drizzle, Better Auth, Zod, Tailwind. Neon and Vercel in production.

| Where | What |
|---|---|
| `src/db/schema.ts` | Tables and database-level rules |
| `src/lib/calc.ts` | Every calculation and risk rule, with no I/O |
| `src/server/access.ts` | The one rule for who may see a transaction |
| `src/server/services.ts` | Every change, each in a database transaction with an audit entry |
| `src/server/read.ts` | Every read, always filtered by the viewer |
| `src/market/` | Price sources and the daily refresh |

### Decisions worth knowing

- **Ownership and access are separate.** A transaction has an owner (the investee). An investor's access is a `mandate` tied to a contract. Investees can see it but have no way to change it, and Prudent can end it only when nothing is owed.
- **Nothing is typed in that can be worked out.** Exposure, shortfall, progress and margin are calculated on read. Money is whole kobo.
- **Published means locked.** Reports go draft, verified, published. Metrics and alerts read published reports only. A correction is a new version with a reason, and the old one stays visible.
- **Tonnes due by this visit.** A count taken mid-purchase is not a shortfall. It defaults to the full agreed volume, and the analyst can lower it.
- **Alerts do not repeat.** Each cause has one alert. It updates, clears itself when the figures recover, and reopens only if things get worse.
- **Evidence stays private.** Files are in Postgres and served through the same access check, with the type read from the file itself.

## Price data

| Source | Covers | Key |
|---|---|---|
| Yahoo Finance (unofficial) | Soybean futures and three-month history | none |
| Mansa Markets API | Soybeans, monthly average | `MANSA_API_KEY` |
| API Ninjas | Soybean futures, last settlement | `API_NINJAS_KEY` |
| MetalCharts | Guangzhou lithium carbonate | `METALCHARTS_API_KEY` |
| ExchangeRate-API | US dollar to naira | none |
| Entered by hand | Nigerian sesame | n/a |

No open feed we found carries Nigerian sesame, so Prudent enters the published price with its date and link, and it is labelled that way. If a source fails, the last good price stays, marked outdated once it is too old. No price is ever simulated. Lithium carbonate is a refined benchmark, not an ore price, so it is never used for margins.

## Assumptions

Volumes, prices and dates the brief did not give are fictional: volumes, prices and dates for Horizon and Meridian, and prices and dates for Alpha. One Prudent user may draft, verify and publish, so a reviewer can run the whole flow; the audit trail records who did each step.

## AI tools used

Claude Code (Claude Opus) helped write the code, tests and this document, research price sources, and check screens in a browser.

## Known limits, and what production needs

- Require a second person to verify. Split the Prudent role further than admin and staff.
- Move evidence to object storage with virus scanning; the current limit is 4 MB per save.
- Email delivery for alerts, invitations and password links, and two-factor sign-in.
- One investor per transaction in the form. The data model already allows several.
- A licensed price feed with an agreement, in place of the unofficial one.
- Postgres row-level security as a second barrier behind the access rule.
