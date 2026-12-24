import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { as, fits, main, openTransaction, panel, section } from "./helpers";

const PHONE = { width: 360, height: 780 },
  DESK = { width: 1280, height: 860 };
const SECTIONS = ["Overview", "Reports", "Risks", "Money", "Prices", "Agreement", "History"];

/** Readable, labelled and usable by keyboard and screen reader: WCAG 2.1 A and AA, which includes text contrast. */
async function accessible(page: Page) {
  await expect(page.locator(".bone")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message ?? ""}`),
  );
  expect(found, `${page.url()} at ${page.viewportSize()!.width}px`).toEqual([]);
}
async function check(page: Page) {
  for (const size of [PHONE, DESK]) {
    await page.setViewportSize(size);
    await accessible(page);
    await fits(page);
  }
}
/** A form that says how many answers are wrong has to show exactly those. */
async function marksEveryProblem(page: Page) {
  const says = await page.getByText(/^Check the (answer|\d+ answers) marked in red\.$/).innerText();
  await expect(page.locator(".field .bad:visible")).toHaveCount(Number(says.match(/\d+/)?.[0] ?? 1));
}
const visit = async (page: Page, paths: string[]) => {
  for (const path of paths) {
    await page.goto(path);
    await check(page);
  }
};
const sections = async (page: Page, business: string) => {
  await openTransaction(page, business);
  for (const name of SECTIONS) {
    await section(page, name).click();
    await check(page);
  }
};

// Each test opens a dozen screens or more, at two sizes, and reads every element on them.
test.describe.configure({ timeout: 240_000 });
test.beforeEach(async ({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

test("screens before signing in", async ({ page }) => {
  await visit(page, ["/login", "/signup", "/forgot", "/join/not-a-link", "/verify/not-a-link", "/nothing-here"]);
  await page.goto("/signup");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await marksEveryProblem(page);
  await check(page);
});

test("an investor's screens", async ({ page }) => {
  await as(page, "Investor A");
  await visit(page, [
    "/",
    "/transactions",
    "/reports",
    "/risks",
    "/market",
    "/activity",
    "/account",
    "/transactions/none",
  ]);
  await sections(page, "Alpha Commodities");
  await page.goto("/reports");
  await main(page).getByRole("link", { name: "Warehouse count, Kano" }).click();
  await expect(page.getByRole("heading", { name: "Findings" })).toBeVisible();
  await check(page);
  await as(page, "Investor B");
  await check(page);
});

test("an investee's screens", async ({ page }) => {
  await as(page, "Alpha Commodities");
  await visit(page, ["/", "/transactions", "/reports", "/risks", "/market", "/activity", "/account"]);
  await sections(page, "Sesame for export, Kano");
  await as(page, "Horizon Trading");
  await check(page);
});

test("Prudent's screens", async ({ page }) => {
  await as(page, "Prudent");
  await visit(page, [
    "/",
    "/transactions",
    "/reports",
    "/risks",
    "/market",
    "/businesses",
    "/team",
    "/activity",
    "/account",
  ]);
  await sections(page, "Alpha Commodities");
  await page.goto("/businesses");
  await main(page).getByRole("link", { name: "Investor A" }).click();
  await expect(page.getByRole("heading", { name: "Who can sign in" })).toBeVisible();
  await check(page);
});

test("Prudent's forms and side panels", async ({ page }) => {
  await as(page, "Prudent");
  await page.goto("/reports");
  await main(page).getByRole("link", { name: "First supplier visit, Kaduna" }).click();
  await expect(page.getByRole("button", { name: "Save and verify" })).toBeVisible();
  await check(page);
  await openTransaction(page, "Alpha Commodities");
  const record = page.url();
  await visit(page, [`${record}/edit`, `${record}/reports/new`]);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Give the report a title.")).toBeVisible();
  await marksEveryProblem(page);
  await check(page);

  const panels = [
    [record, "Record a repayment", "Record repayment"],
    [`${record}?tab=risks`, "Recommend an action", "Share with both parties"],
    [`${record}?tab=risks`, "Raise an alert", "Raise the alert"],
    [`${record}?tab=money`, "Add an investor", "Add this investor"],
    ["/market", "Enter a price", "Save price"],
    ["/market", "Add a commodity", "Add this commodity"],
    ["/businesses", "Add a business", "Add this business"],
    ["/team", "Invite a colleague", "Make the invitation"],
  ];
  for (const [path, button, save] of panels) {
    await page.setViewportSize(PHONE);
    await page.goto(path);
    await page.getByRole("button", { name: button }).locator("visible=true").first().click();
    await expect(panel(page)).toBeVisible();
    await accessible(page);
    await panel(page).getByRole("button", { name: save }).click();
    await marksEveryProblem(page);
    await accessible(page);
    await fits(page);
  }

  await page.setViewportSize(PHONE);
  await page.goto("/transactions/new");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator(".field .bad:visible")).toHaveCount(4);
  await check(page);
  await page.getByLabel("Investee", { exact: true }).selectOption({ label: "Alpha Commodities" });
  await page.getByLabel("Investor", { exact: true }).selectOption({ label: "Investor B" });
  await page.getByLabel("Contract reference").fill("INV-B/ALPHA/09");
  await page.getByLabel("Capital deployed, in naira").fill("10000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await check(page);
  await page.getByLabel("Short title").fill("Sesame, a very long title that has to wrap on a small phone screen");
  await page.getByLabel("Commodity", { exact: true }).selectOption({ label: "Sesame" });
  await page.getByLabel("Agreed volume, in tonnes").fill("1234.5");
  await page.getByLabel("Commercial activity").fill("Buy sesame.");
  await page.getByLabel("Starts").fill("2026-12-01");
  await page.getByLabel("Ends").fill("2027-04-30");
  await page.getByLabel("Buying price per tonne, in naira").fill("1000000");
  await page.getByLabel("Planned selling price per tonne").fill("900000");
  await page.getByRole("button", { name: "Continue" }).click();
  await check(page);
  await page.getByLabel("Milestone 1", { exact: true }).fill("Everything sold");
  await page.getByLabel("Due", { exact: true }).first().fill("2027-04-30");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible();
  await check(page);
});
