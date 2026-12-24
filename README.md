# Prudent Monitoring

Independent monitoring of financed trade. Prudent counts what an investee has actually done, compares it with what was agreed, and shows both sides the gap.

One picture runs through the app and its emails: **a stack of sacks is the volume agreed. Solid sacks are what Prudent has counted, hatched ones are missing, and pale ones are still to come.**

**Live at https://prudent-trade-monitoring.vercel.app**

- [How to test it](docs/how-to-test.md): the three portals, the sample accounts, and how Prudent approves a new business
- [Technical document](docs/technical-document.md): architecture, data sources, decisions and limits

## Run it

Needs Node 22+ and pnpm. No database to install: without `DATABASE_URL` it uses an embedded Postgres in `.data/pg`.

```bash
pnpm install
cp .env.example .env.local   # set BETTER_AUTH_SECRET and DEMO_PASSWORD
pnpm run setup               # tables, sample data, first prices
pnpm dev -p 3210
```

### Database

Production is Neon Postgres. The app connects through the pooled address (`DATABASE_URL`). `pnpm run setup` creates the tables over the direct one (`DATABASE_URL_UNPOOLED`), because migrations need one steady connection. `vercel.json` puts the app in the database's own region, because pages make several queries and each one is slow from far away.

With `DATABASE_URL` in `.env.local`, everything you run locally uses that database, `pnpm run setup` included. Leave it empty for the embedded one, or use `neon checkout` to work on a separate branch.

### Put it online

1. Import the repository into Vercel. No build settings need changing.
2. Add `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `MANSA_API_KEY` and `METALCHARTS_API_KEY`. Leave `BETTER_AUTH_URL` out, because the app uses its Vercel address. Set it only for a custom domain.
3. Run `pnpm run setup` on your own computer against the same database: once before the first deploy, and again whenever `drizzle/` has a new file. It is safe to repeat.

Vercel then calls `/api/cron/prices` every day at 17:00 UTC to check prices and risks, as set in `vercel.json`. After that, every push to `main` goes live by itself.

### Checks

`pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build && pnpm test:e2e` (first run `pnpm exec playwright install chromium`, or set `E2E_BROWSER` to an installed browser). `pnpm format` tidies the code. Browser tests ignore `DATABASE_URL`. To run them against Neon, set `E2E_DATABASE_URL` and `E2E_DATABASE_URL_UNPOOLED` to a throwaway branch.

| Browser test       | What it covers                                                                         |
| ------------------ | -------------------------------------------------------------------------------------- |
| `brief.spec.ts`    | Every requirement in the assessment, in its order                                      |
| `workflow.spec.ts` | The eight steps through all three portals, and that signed-out visitors reach nothing  |
| `signup.spec.ts`   | Signing up, Prudent's check, the first transaction, and forgotten passwords            |
| `accounts.spec.ts` | Invitations, switching someone off, password guessing, and the shared sample accounts  |
| `paths.spec.ts`    | Prudent's daily jobs, amended reports, late money, and advice for one of two investors |
| `screens.spec.ts`  | Every screen at 360px and 1280px, with contrast and accessibility checks               |

To build a second copy while one is running, set `NEXT_DIST_DIR` to another folder for both the build and the start.

## Accounts

All use `DEMO_PASSWORD`. Sign in with the email and password; there is no other way in.

| Email                                                                 | Role      |
| --------------------------------------------------------------------- | --------- |
| desk@prudent.example                                                  | Prudent   |
| team@investor-a.example, team@investor-b.example                      | Investors |
| office@alpha.example, office@horizon.example, office@meridian.example | Investees |

The sample Prudent account is an admin, so reviewers can check new businesses and invite people. The six sample accounts are shared, so they cannot be switched off or have their passwords changed. While they are on, someone waiting for approval is also told how to do Prudent's part with the sample login. Set `LOCK_DEMO_ACCOUNTS=0` to retire both.

### How accounts work

- **Sign up:** create an account, confirm the email, choose investor or investee, add the business, then see how to read the dashboard. Each step is saved. No dashboard page opens until the last one is done.
- **Nobody can sign up as Prudent or into an existing business.** A new business sees no records and cannot be used in a transaction until Prudent confirms it, on Home or under Businesses, with a note of how it was checked. Prudent's admins are emailed when someone signs up, and the person is emailed the answer. If the name matches an existing one, Prudent is warned and the person signing up is not told.
- **Invitations:** an admin can invite someone straight into a business or the Prudent team. Role and business come from the invitation, never from the form.
- **Forgot password:** emails a link that works once, for 1 hour. The answer is the same whether or not the account exists. Sign-up does say when an email is already used.
- **Links:** only a hash is stored. **Sessions** last 12 hours and extend while in use. A new password or a switched-off account ends them at once.
- **Limits:** five wrong passwords for one email from one address pauses sign-in for 15 minutes. Sign-ups and emails are limited too. Counts live in the database, so they hold across servers.

### Email

Every email is a React Email template in `src/emails`, with a plain-text version and no images to load. `pnpm run mail preview` writes them all to `.mail/index.html`. People are emailed about their account, a business being checked, a transaction opening, and each new risk or recommendation.

Set `RESEND_API_KEY` and `EMAIL_FROM` to send through Resend. `pnpm run mail you@example.com` sends a test and says what happened. A send that fails briefly is tried again, never twice to the same person. The sign-up page only says "sent" when Resend accepted the email.

The live site sends from `prudent.danielolawoyin.com`, a domain verified at Resend, so its emails reach anyone and new people must confirm their address. For a copy of your own, verify a domain too. `onboarding@resend.dev`, Resend's test sender, also works, but it only reaches the owner of the Resend account. Everyone else is told so and carries on, and Prudent sees that their address is unconfirmed.

Without Resend, `EMAIL_OUTBOX` writes emails to a file locally, and `pnpm run mail` shows the latest. With neither, new people also carry on unconfirmed, and "forgot password" says email is not set up.

## How it is built

Next.js (App Router), TypeScript, Postgres with Drizzle, Better Auth, Zod, Tailwind. Neon and Vercel in production.

| Where                    | What                                                             |
| ------------------------ | ---------------------------------------------------------------- |
| `src/db/schema.ts`       | Tables and database-level rules                                  |
| `src/lib/calc.ts`        | Every calculation and risk rule, with no I/O                     |
| `src/server/access.ts`   | Who may see a transaction, and which alerts and advice in it     |
| `src/server/services.ts` | Every change, each in a database transaction with an audit entry |
| `src/server/read.ts`     | Every read, always filtered by the viewer                        |
| `src/server/tell.ts`     | Who is emailed when something changes                            |
| `src/emails/`            | The email templates                                              |
| `src/market/`            | Price sources and the daily refresh                              |

### Decisions worth knowing

- **Ownership and access are separate.** A transaction has an owner (the investee). An investor's access is a `mandate` tied to a contract. Investees can see it but have no way to change it, and Prudent can end it only when nothing is owed.
- **Nothing is typed in that can be worked out.** Exposure, shortfall, progress and margin are calculated on read. Money is whole kobo.
- **Published means locked.** Reports go draft, verified, published. Metrics and alerts read published reports only. A correction is a new version with a reason, and the old one stays visible.
- **Tonnes due by this visit.** A count taken mid-purchase is not a shortfall. It defaults to the full agreed volume, and the analyst can lower it.
- **Four things raise an alert by themselves:** goods short of what was due, a price that fell too far, a milestone past its date, and money not repaid by the end of the agreement. The last one belongs to one contract.
- **Investors on the same transaction never learn about each other.** Their capital, repayments, late money and the advice meant for them stay private: on every page, in the history and in emails.
- **Alerts do not repeat.** Each cause has one alert. It updates, and clears itself when the figures recover. One that a person closed reopens only if things get worse, and a problem that goes away and returns raises a new alert.
- **History is only ever added to.** The database itself refuses to change or delete an entry.
- **Agreements can change, with a reason.** Volume, dates and limits can be edited, and investors added. The history keeps the old and new values.
- **Evidence stays private.** Files are in Postgres and served through the same access check, with the type read from the file itself.

## Price data

| Source                     | Covers                                  | Key                   |
| -------------------------- | --------------------------------------- | --------------------- |
| Yahoo Finance (unofficial) | Soybean futures and three-month history | none                  |
| Mansa Markets API          | Soybeans, monthly average               | `MANSA_API_KEY`       |
| API Ninjas                 | Soybean futures, last settlement        | `API_NINJAS_KEY`      |
| MetalCharts                | Guangzhou lithium carbonate             | `METALCHARTS_API_KEY` |
| ExchangeRate-API           | US dollar to naira                      | none                  |
| Entered by hand            | Nigerian sesame                         | n/a                   |

No open feed we found carries Nigerian sesame, so Prudent enters the published price with its date and link, and it is labelled that way. If a source fails, the last good price stays, marked outdated once it is too old. No price is ever simulated. Lithium carbonate is a refined benchmark, not an ore price, so it is never used for margins.

## Assumptions

Volumes, prices and dates the brief did not give are fictional: volumes, prices and dates for Horizon and Meridian, and prices and dates for Alpha. One Prudent user may draft, verify and publish, so a reviewer can run the whole flow; the audit trail records who did each step.

## AI tools used

Claude Code (Claude Opus) wrote most of the code, tests and documents, researched price sources, and checked the screens in a browser. The [technical document](docs/technical-document.md) says how it was directed and checked.

## Known limits, and what production needs

- Require a second person to verify. Split the Prudent role further than admin and staff.
- Move evidence to object storage with virus scanning; the current limit is 4 MB per save.
- A queue for emails, so that none is lost if Resend is down.
- Two-step sign-in, at least for Prudent's team.
- A licensed price feed with an agreement, in place of the unofficial one.
- Postgres row-level security as a second barrier behind the access rule.
