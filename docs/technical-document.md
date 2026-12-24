# Prudent Monitoring: technical document

A short guide to what was built, why, and what is still missing. The app is live at https://prudent-trade-monitoring.vercel.app. To try it, start with [how to test it](how-to-test.md).

## 1. Technology and architecture

| Part         | Choice                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| App          | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4                                        |
| Data         | PostgreSQL on Neon, Drizzle ORM. Local copies and tests use an embedded Postgres, with no install    |
| Accounts     | Better Auth, with sessions in the database                                                           |
| Checks input | Zod, on the server, for every form. Opening a transaction runs the same rules in the browser too     |
| Email        | React Email templates, sent through Resend                                                           |
| Tests        | Vitest for rules and services, Playwright for full journeys in a real browser, axe for accessibility |
| Hosting      | Vercel, with a daily job that checks prices                                                          |

It is one application, not several services. The brief is one team working on one set of records, so splitting it would add work without adding safety.

A change moves through the same layers every time:

1. **A page** reads through `src/server/read.ts`. Every read takes the person who is asking, and returns only what they may see.
2. **A form** calls a server action, which calls one function in `src/server/services.ts`. That function checks the role, checks the input, and saves everything in one database transaction, with an entry in the history.
3. **The risk rules** run inside that same transaction, on published figures only. They look for goods short of what was due, a price that fell too far, a milestone past its date, and money not repaid by the end of the agreement.
4. **Emails** go out after the page has answered.

Every calculation lives in `src/lib/calc.ts`, which touches no database, so each rule can be read and tested alone.

### Ownership and access

- A transaction has an **owner**: the investee.
- An investor's access is a separate record, a **mandate**, tied to a contract. It holds the capital that investor deployed.
- **Prudent** writes, checks and publishes.

One function decides who may see a transaction: `visibleTo` in `src/server/access.ts`. Pages, evidence files, reports, history and emails all go through it. Anything that is not yours answers "not found", so it does not even confirm that the record exists.

An investee can see who has access but has no way to change it. Prudent can end an investor's access only once nothing is owed.

## 2. Outside data

| Source            | What it gives                                         | How it is used                                            |
| ----------------- | ----------------------------------------------------- | --------------------------------------------------------- |
| Yahoo Finance     | Chicago soybean futures, with three months of history | Price, chart, margin and price alerts                     |
| Mansa Markets API | Soybeans, monthly average                             | A second source to compare with                           |
| MetalCharts API   | Lithium carbonate, Guangzhou                          | A market benchmark. Never used for margins                |
| API Ninjas        | Soybean futures                                       | Supported, but not connected yet                          |
| ExchangeRate-API  | US dollars to naira                                   | Turns every price into naira a tonne                      |
| Entered by hand   | Nigerian sesame                                       | Prudent copies the published price with its date and link |

Prices are checked every day, and whenever Prudent presses "Check prices now". Each price shows its currency, unit, source, date and when it was last updated.

- **A source fails:** the others carry on, and the last good price stays.
- **A price is too old:** it is marked "Outdated", and margins that depend on it are hidden.
- **There is no price:** the page says so. No price in the app is simulated.

No free feed I found covers Nigerian sesame, so it is entered by hand and labelled that way.

## 3. AI tools

I used one AI tool, Claude Code (Claude Opus), from start to finish.

- **What it did:** researched price sources, wrote most of the code, tests and documents, and checked its own work by running the app in a real browser and looking at pictures of each screen.
- **What I did:** set the direction and decided what was good enough. That includes accounts before any dashboard, no shortcut logins, the password rules, which price providers to sign up with, the layout, and sending the screens and emails back to be redesigned when the first versions were not good enough.
- **How the work was checked:** every requirement in the brief is covered by a browser test. Writing those tests found real faults, such as a page that broke when one of several investors was repaid in full.

## 4. Working hours

**Daniel: write your actual hours here before you submit.**

## 5. Decisions and trade-offs

- **Prudent approves new businesses.** Anyone can sign up as an investor or investee, but they see no records until someone at Prudent has checked them and written down how. It is slower than open sign-up, and it is what keeps a stranger from claiming to be an investor.
- **Nothing is stored that can be worked out.** Exposure, shortfall, progress and margin are calculated each time, so they cannot drift away from the records. This costs a little speed.
- **A published report is locked.** A correction is a new version with a reason. The old one stays readable.
- **"Tonnes due by this visit."** A count taken halfway through buying is not a shortfall. The figure starts at the full agreed volume, and whoever writes the report can lower it.
- **An alert is raised once per cause.** It updates itself, and closes itself when the figures recover. If a person closes it, it comes back only if things get worse. If the problem goes away and later returns, that is a new alert. People are emailed once, and again only if it becomes more serious.
- **Investors on the same transaction never learn about each other.** Each one sees their own capital, repayments and late money, and the advice meant for them or for everyone. This holds in the app, the history and the emails.
- **Early signs are separate from alerts.** A price drifting down or too much money with one business is shown before any limit is broken, and nobody is asked to act yet.
- **Evidence is stored in the database.** It is simple and private, and every file is read through the same access rule. It limits each save to 4 MB. Bigger photos are made smaller in the browser first, which also removes the time and place a phone stores inside them.
- **One person can write, verify and publish.** This lets a reviewer run the whole flow alone. The history records who did each step.
- **Money is stored as whole kobo,** so totals are never off by a rounding error.

### Assumptions

- The brief gives capital and repayments for the three sample transactions, and volumes for Alpha only. The other volumes, prices and dates are made up, and every business is fictional.
- "Deviation" is measured against what was due at the time of the count. An alert is raised above the agreed limit, not at it.
- Only principal is tracked. The brief does not mention interest or fees.

## 6. Known limits

- **Email:** Resend's free plan sends up to 100 emails a day, and replies are not received. Nothing is sent to the six sample accounts, because their addresses are made up.
- **Sesame:** its price has to be entered by hand, and is marked outdated after seven days.
- **Lithium:** the price is for refined carbonate, not ore, so it is shown as a benchmark only.
- **Yahoo Finance** has no official public API, so that feed could change without notice.
- **An email that fails** after three quick tries is not sent again later. The alert still shows in the app.
- **Lists** load in full, and the activity page shows the latest 200 entries. That suits dozens of transactions, not thousands.

## 7. Before real use

1. A second person must verify a report before it is published.
2. A queue for emails, so that no message is lost.
3. Two-step sign-in, at least for Prudent's team.
4. Evidence in private file storage, with virus scanning and the original photos kept.
5. Access rules inside the database too (row-level security), as a second lock behind the app's own.
6. A paid price feed with a contract, and a source for Nigerian sesame.
7. Error monitoring, tested backups, and automatic checks on every change.

## 8. Where each requirement is

Every line below is covered by a browser test in [`e2e/brief.spec.ts`](../e2e/brief.spec.ts). The eight steps of section 6 are in [`e2e/workflow.spec.ts`](../e2e/workflow.spec.ts).

| Requirement                                      | Where to see it                                        |
| ------------------------------------------------ | ------------------------------------------------------ |
| **Prudent:** profiles and transaction records    | Businesses. Transactions, "Open a transaction"         |
| Linking investors and investees                  | The same form. A transaction, Money, "Add an investor" |
| Values, commodities, activities, milestones      | A transaction, Agreement                               |
| Findings and evidence                            | A transaction, "Write a report"                        |
| Prepare, verify, publish                         | The three steps at the top of a report                 |
| Repayments and exposure                          | A transaction, "Record a repayment"                    |
| Risks and alerts                                 | Risks. A transaction, Risks, "Raise an alert"          |
| Recommendations                                  | An alert, "Recommend an action"                        |
| History                                          | A transaction, History. Activity                       |
| **Investor:** portfolio dashboard                | Home                                                   |
| Progress, money, reports, evidence               | A transaction                                          |
| Market prices for their goods                    | Prices. A transaction, Prices                          |
| Emerging risks, alerts, recommendations          | Risks. Home. Email                                     |
| **Investee:** their records and performance      | Home. A transaction                                    |
| What they owe                                    | Home. A transaction, Money                             |
| Who can see their records                        | Home, "Who can see your records"                       |
| **Prices:** source, unit, currency, last updated | Prices                                                 |
| Missing or outdated prices                       | Prices. The to-do list on Prudent's Home               |
| Charts, several sources, margins, exposure       | Prices. A transaction, Prices                          |
| Automatic price alerts                           | Risks                                                  |
