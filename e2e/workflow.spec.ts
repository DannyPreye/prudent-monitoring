import { expect, test } from "@playwright/test";
import { samplePdf } from "../src/server/seed";
import { as, heading, main, panel, section } from "./helpers";

const count = { name: "count.pdf", mimeType: "application/pdf", buffer: samplePdf(["count"]) };

test("the eight steps in the brief, through all three portals", async ({ page }) => {
  await test.step("the sample data gives the exposures in the brief", async () => {
    await as(page, "Investor A");
    await expect(heading(page)).toContainText("₦130m");
    await expect(main(page).getByText("Alpha Commodities: Procurement is 20% short")).toBeVisible();
    await as(page, "Investor B");
    await expect(heading(page)).toContainText("₦50m");
    await expect(page.getByText("Alpha Commodities")).toHaveCount(0);
  });

  await as(page, "Prudent");
  await test.step("1. Prudent opens a record for an investee and assigns the investor", async () => {
    await page.getByRole("link", { name: "Open a transaction" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Choose the investee.")).toBeVisible();
    await page.getByLabel("Investee", { exact: true }).selectOption({ label: "Horizon Trading" });
    await page.getByLabel("Investor", { exact: true }).selectOption({ label: "Investor B" });
    await page.getByLabel("Contract reference").fill("INV-B/HORIZON/01");
    await page.getByLabel("Capital deployed, in naira").fill("40000000");
    await expect(page.getByText("₦40m", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
  });
  await test.step("2. Prudent sets the activity, the money and the milestones", async () => {
    await page.getByLabel("Short title").fill("Soybeans, second season");
    await page.getByLabel("Commodity", { exact: true }).selectOption({ label: "Soybeans" });
    await page.getByLabel("Agreed volume, in tonnes").fill("50");
    await page.getByLabel("Commercial activity").fill("Buy soybeans and supply a mill.");
    await page.getByLabel("Starts").fill("2026-12-01");
    await page.getByLabel("Ends").fill("2027-04-30");
    await expect(page.getByText("An alert is raised below")).toContainText("45 t");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Milestone 1", { exact: true }).fill("Stock in warehouse");
    await page.getByLabel("Due", { exact: true }).first().fill("2027-02-15");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Is this right?" })).toBeVisible();
    await page.getByRole("button", { name: "Open the record" }).click();
    await expect(heading(page)).toHaveText("Soybeans, second season");
    await expect(page.getByText("The record is open. Horizon Trading and Investor B can see it.")).toBeVisible();
  });
  const record = page.url();

  await test.step("3. Prudent writes up a visit, with evidence", async () => {
    await main(page).getByRole("link", { name: "Write a report" }).first().click();
    await page.getByLabel("Title").fill("First count");
    await page.getByLabel("Date of visit").fill("2026-12-20");
    await page.getByLabel("Where").fill("Kaduna");
    await page.getByLabel("Total tonnes counted so far").fill("40");
    await page.getByLabel("Findings").fill("Ten tonnes are missing.");
    await expect(page.getByText("Publishing this will raise an alert: 20% short, over the 10% limit.")).toBeVisible();
    await page.getByLabel("Evidence to add").setInputFiles(count);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
  });
  const report = page.url(),
    file = (await page.getByRole("link", { name: /count\.pdf/ }).getAttribute("href"))!;

  await test.step("4. Prudent verifies it, and nobody outside sees anything yet", async () => {
    await page.getByRole("button", { name: "Save and verify" }).click();
    await expect(page.getByRole("button", { name: "Publish to both parties" })).toBeVisible();
    for (const who of ["Investor B", "Horizon Trading"]) {
      await as(page, who);
      await page.goto(record);
      await expect(page.getByText("No count has been published yet")).toBeVisible();
      await expect(page.getByText("Nothing published yet")).toBeVisible();
      await page.goto(report);
      await expect(page.getByText("We could not find that")).toBeVisible();
      expect((await page.request.get(file)).status()).toBe(404);
    }
    await as(page, "Prudent");
    await page.goto(report);
    await page.getByRole("button", { name: "Publish to both parties" }).click();
    await expect(
      page.getByText(/^Published\. Horizon Trading and Investor B can see it now\. 1 alert open\./),
    ).toBeVisible();
  });

  await test.step("5 and 6. Both dashboards change, and the shortfall raises an alert by itself", async () => {
    for (const who of ["Investor B", "Horizon Trading"]) {
      await as(page, who);
      await expect(
        main(page)
          .getByText(/Procurement is 20% short/)
          .first(),
      ).toBeVisible();
      await page.goto(record);
      await expect(main(page).getByText("counted of 50 t agreed")).toBeVisible();
      await expect(main(page).getByText("20% short of what was due on 20 Dec 2026")).toBeVisible();
      await expect(page.getByRole("link", { name: "First count" })).toBeVisible();
      expect((await page.request.get(file)).status()).toBe(200);
    }
  });

  await test.step("7. Prudent recommends an action, and both parties see it", async () => {
    await as(page, "Prudent");
    await page.goto(record);
    await page.getByRole("link", { name: "Recommend an action" }).click();
    await panel(page).getByLabel("What should happen").fill("Replace the late supplier by January.");
    await panel(page).getByRole("button", { name: "Share with both parties" }).click();
    await expect(page.getByText("Recommendation shared with both parties.")).toBeVisible();
    for (const who of ["Investor B", "Horizon Trading"]) {
      await as(page, who);
      await page.goto(record);
      await expect(main(page).getByText("Replace the late supplier by January.").first()).toBeVisible();
    }
  });

  await test.step("8. Prudent records a repayment, and the exposure falls", async () => {
    await as(page, "Prudent");
    await page.goto(record);
    await page.getByRole("button", { name: "Record a repayment" }).click();
    await panel(page).getByLabel("Amount, in naira").fill("90000000");
    await panel(page).getByLabel("Date paid").fill("2026-12-21");
    await panel(page).getByLabel("Bank reference").fill("HZ-1");
    await panel(page).getByRole("button", { name: "Record repayment" }).click();
    await expect(panel(page).getByText(/more than the ₦40m/)).toBeVisible();
    await expect(panel(page).getByLabel("Bank reference")).toHaveValue("HZ-1");
    await panel(page).getByLabel("Amount, in naira").fill("15000000");
    await panel(page).getByRole("button", { name: "Record repayment" }).click();
    await expect(page.getByText(/Repayment recorded\. ₦25m/)).toBeVisible();
    await as(page, "Investor B");
    await expect(heading(page)).toContainText("₦75m");
    await as(page, "Horizon Trading");
    await page.goto(record);
    await expect(main(page).getByText("left to repay").first()).toBeVisible();
    await expect(main(page).getByText("₦25m", { exact: true }).first()).toBeVisible();
  });

  await test.step("the history shows every step, in order, and nobody else can open the record", async () => {
    await section(page, "History").click();
    const history = page.getByRole("tabpanel").getByRole("listitem");
    await expect(history.first()).toContainText("Recorded a principal repayment of ₦15m");
    await expect(history.last()).toContainText("Opened the record for Horizon Trading");
    await expect(page.getByRole("tabpanel").getByText("Drafted")).toHaveCount(0);
    for (const who of ["Investor A", "Alpha Commodities"]) {
      await as(page, who);
      await page.goto(record);
      await expect(page.getByText("We could not find that")).toBeVisible();
      expect((await page.request.get(file)).status()).toBe(404);
    }
  });
});

test("signed-out visitors reach nothing, and wrong passwords are refused", async ({ page }) => {
  for (const path of [
    "/",
    "/welcome",
    "/transactions",
    "/reports",
    "/risks",
    "/market",
    "/businesses",
    "/team",
    "/activity",
    "/account",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/login/);
  }
  await expect(page.getByText(/look around/i)).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(2);
  expect((await page.request.get("/api/cron/prices")).status()).toBe(404);
  const direct = { email: "x@x.example", password: "long-enough-password", name: "x", role: "prudent" };
  expect((await page.request.post("/api/auth/sign-up/email", { data: direct })).ok()).toBe(false);
  await page.getByLabel("Email").fill("desk@prudent.example");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("do not match an account")).toBeVisible();
});
