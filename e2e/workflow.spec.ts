import { expect, test, type Page } from "@playwright/test";
import { samplePdf } from "../src/server/seed";

const as = async (page: Page, who: string) => { await page.context().clearCookies(); await page.goto("/login"); await page.getByRole("button", { name: new RegExp(`^${who}`) }).click(); await page.waitForURL("/"); };
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test("the brief's workflow, through all three portals", async ({ page }) => {
  await as(page, "Investor A"); await expect(page.getByRole("heading", { level: 1 })).toContainText("₦130m");
  await as(page, "Investor B"); await expect(page.getByRole("heading", { level: 1 })).toContainText("₦50m"); await expect(page.getByText("Alpha Commodities")).toHaveCount(0);

  await as(page, "Prudent"); await page.getByRole("link", { name: "Open a transaction" }).click();
  await page.getByRole("button", { name: "Open the record" }).click(); await expect(page.getByText("Choose the investee.").first()).toBeVisible();
  await page.getByLabel(/^Investee/).selectOption({ label: "Horizon Trading" }); await page.getByLabel(/^Investor/).selectOption({ label: "Investor B" });
  await page.getByLabel("Contract reference").fill("INV-B/HORIZON/01"); await page.getByLabel(/^Capital deployed/).fill("40000000");
  await page.getByLabel("Short title").fill("Soybeans, second season"); await page.getByLabel("Commodity", { exact: true }).selectOption({ label: "Soybeans" }); await page.getByLabel(/^Agreed volume/).fill("50");
  await page.getByLabel(/^Commercial activity/).fill("Buy soybeans and supply a mill."); await page.getByLabel("Starts").fill("2026-12-01"); await page.getByLabel("Ends").fill("2027-04-30");
  await page.getByLabel("Milestone 1").fill("Stock in warehouse"); await page.getByLabel("Due", { exact: true }).first().fill("2027-02-15");
  await expect(page.getByText("falls below")).toContainText("45 t");
  await page.getByRole("button", { name: "Open the record" }).click(); await expect(page.getByRole("heading", { level: 1 })).toHaveText("Soybeans, second season");
  const record = page.url();

  await page.getByRole("link", { name: "Write a report" }).click();
  await page.getByLabel("Title").fill("First count"); await page.getByLabel("Date of visit").fill("2026-12-20"); await page.getByLabel("Where").fill("Kaduna"); await page.getByLabel(/^Total tonnes/).fill("40"); await page.getByLabel("What you found").fill("Ten tonnes are missing.");
  await expect(page.getByText("Publishing this will raise an alert: 20% short")).toBeVisible();
  await page.getByLabel(/^Evidence/).setInputFiles({ name: "count.pdf", mimeType: "application/pdf", buffer: samplePdf(["count"]) });
  await page.getByRole("button", { name: "Save draft" }).click(); await expect(page.getByRole("link", { name: "count.pdf" })).toBeVisible();
  const report = page.url(), file = (await page.getByRole("link", { name: "count.pdf" }).getAttribute("href"))!;
  await page.getByRole("button", { name: "Save and verify" }).click(); await expect(page.getByRole("button", { name: "Publish to both parties" })).toBeVisible();

  await as(page, "Investor B"); await page.goto(record); await expect(page.getByText("Prudent has not published a report yet.")).toBeVisible();
  await page.goto(report); await expect(page.getByText("We could not find that")).toBeVisible(); expect((await page.request.get(file)).status()).toBe(404);

  await as(page, "Prudent"); await page.goto(report); await page.getByRole("button", { name: "Publish to both parties" }).click(); await expect(page.getByRole("heading", { name: "Procurement is 20% short" })).toBeVisible();
  await page.getByText("Recommend an action").click(); await page.getByLabel("What should happen").fill("Replace the late supplier by January."); await page.getByRole("button", { name: "Share with both parties" }).click(); await expect(page.getByText("Recommendation shared with both parties.")).toBeVisible();
  await page.getByText("Record a repayment").click(); await page.getByLabel(/^Amount/).fill("90000000"); await page.getByLabel("Date paid").fill("2026-12-21"); await page.getByLabel("Bank reference").fill("HZ-1"); await page.getByRole("button", { name: "Record repayment" }).click();
  await expect(page.getByText(/more than the ₦40m/)).toBeVisible(); await expect(page.getByLabel("Bank reference")).toHaveValue("HZ-1");
  await page.getByLabel(/^Amount/).fill("15000000"); await page.getByRole("button", { name: "Record repayment" }).click(); await expect(page.getByText("₦25m still outstanding")).toBeVisible();

  await as(page, "Investor B"); await expect(page.getByRole("heading", { level: 1 })).toContainText("₦75m"); await page.goto(record);
  await expect(page.getByText("Replace the late supplier by January.").first()).toBeVisible(); await expect(page.getByRole("link", { name: "First count" })).toBeVisible(); expect((await page.request.get(file)).status()).toBe(200);
  await as(page, "Horizon Trading"); await page.goto(record); await expect(page.getByText("₦25m still to repay")).toBeVisible(); await expect(page.getByText("Replace the late supplier by January.").first()).toBeVisible();

  for (const who of ["Investor A", "Alpha Commodities"]) { await as(page, who); await page.goto(record); await expect(page.getByText("We could not find that")).toBeVisible(); expect((await page.request.get(file)).status()).toBe(404); }
});

test("signed-out visitors reach nothing, and wrong passwords are refused", async ({ page }) => {
  for (const p of ["/", "/transactions", "/market", "/profiles", "/people", "/account"]) { await page.goto(p); await expect(page).toHaveURL(/login/); }
  expect((await page.request.get("/api/cron/prices")).status()).toBe(404);
  expect((await page.request.post("/api/auth/sign-up/email", { data: { email: "x@x.example", password: "long-enough-password", name: "x", role: "prudent" } })).ok()).toBe(false);
  await page.getByLabel("Email").fill("desk@prudent.example"); await page.getByLabel("Password").fill("wrong-password"); await page.getByRole("button", { name: "Sign in", exact: true }).click(); await expect(page.getByText("do not match an account")).toBeVisible();
});

test("no screen scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 }); await page.goto("/login"); await fits(page);
  for (const who of ["Investor A", "Alpha Commodities", "Prudent"]) { await as(page, who); await fits(page); await page.goto("/market"); await fits(page); }
  for (const p of ["/transactions", "/transactions/new", "/profiles", "/people", "/account"]) { await page.goto(p); await fits(page); }
  await page.goto("/transactions"); await page.getByRole("link", { name: "Alpha Commodities" }).click(); await expect(page.getByText("Who can see this")).toBeVisible(); await fits(page);
  await page.getByRole("link", { name: "Warehouse count, Kano" }).click(); await expect(page.getByText("Record of this report")).toBeVisible(); await fits(page);
});
