import { expect, test } from "@playwright/test";
import { samplePdf } from "../src/server/seed";
import { as, daysAgo, fits, heading, inMenu, main, openTransaction, panel, phonePhoto, section } from "./helpers";

test("each job on Prudent's home page opens the right form in one click", async ({ page }) => {
  await as(page, "Prudent");
  const jobs = main(page).getByRole("list").first();
  // The most serious risk comes first.
  await jobs.getByRole("link", { name: "Recommend an action" }).first().click();
  await expect(panel(page).getByText(/Procurement is 20% short/)).toBeVisible();
  await expect(panel(page).getByLabel("What should happen")).toBeFocused();
  await page.goto("/");
  await jobs.getByRole("link", { name: "Check and verify" }).click();
  await expect(heading(page)).toHaveText("First supplier visit, Kaduna");
  await expect(page.getByRole("button", { name: "Save and verify" })).toBeVisible();
});

test("a link to a section or a form works every time, not only the first", async ({ page }) => {
  await as(page, "Prudent");
  await openTransaction(page, "Alpha Commodities");
  const next = page.getByRole("region", { name: "Next step" }).getByRole("link", { name: "Recommend an action" });
  for (const from of ["Overview", "Risks", "Money"]) {
    await section(page, from).click();
    await next.click();
    await expect(panel(page).getByLabel("What should happen")).toBeVisible();
    await panel(page).getByRole("button", { name: "Close" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(section(page, "Risks")).toHaveAttribute("aria-selected", "true");
  }
  await page.reload();
  await expect(section(page, "Risks")).toHaveAttribute("aria-selected", "true");
  await expect(panel(page)).toHaveCount(0);
});

test("clients open any of their transactions from the menu on every page", async ({ page }) => {
  await as(page, "Investor A");
  for (const path of ["/", "/transactions", "/reports", "/risks", "/market", "/activity", "/account"]) {
    await page.goto(path);
    await inMenu(page, /Horizon Trading/).click();
    await expect(heading(page)).toHaveText("Soybeans for local crushers");
    await inMenu(page, /Alpha Commodities/).click();
    await expect(heading(page)).toHaveText("Sesame for export, Kano");
  }
  await as(page, "Alpha Commodities");
  for (const path of ["/", "/reports", "/account"]) {
    await page.goto(path);
    await inMenu(page, /Sesame for export, Kano/).click();
    await expect(heading(page)).toHaveText("Sesame for export, Kano");
  }
});

test("a missing business or commodity can be added without losing the form", async ({ page }) => {
  await as(page, "Prudent");
  await page.goto("/transactions/new");
  await page.getByLabel("Contract reference").fill("INV-A/KEBBI/01");
  await page.getByLabel("Capital deployed, in naira").fill("25,000,000");
  await page.getByRole("button", { name: "Not in the list? Add it" }).first().click();
  await panel(page).getByRole("button", { name: "Add this business" }).click();
  await expect(panel(page).getByText("Enter the name of the business.")).toBeVisible();
  await panel(page).getByLabel("Name", { exact: true }).fill("Kebbi Grains");
  await panel(page).getByRole("button", { name: "Add this business" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByLabel("Investee", { exact: true }).locator("option:checked")).toHaveText("Kebbi Grains");
  await expect(page.getByLabel("Contract reference")).toHaveValue("INV-A/KEBBI/01");
  await page.getByLabel("Investor", { exact: true }).selectOption({ label: "Investor A" });
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("button", { name: "Not in the list? Add it" }).locator("visible=true").click();
  await panel(page).getByLabel("Name", { exact: true }).fill("Cocoa");
  await panel(page).getByLabel("What its price describes").fill("Dried cocoa beans, farm gate, Ondo");
  await panel(page).getByRole("button", { name: "Add this commodity" }).click();
  await expect(page.getByLabel("Commodity", { exact: true }).locator("option:checked")).toHaveText("Cocoa");
  await page.getByLabel("Short title").fill("Cocoa for export");
  await page.getByLabel("Agreed volume, in tonnes").fill("12");
  await page.getByLabel("Commercial activity").fill("Buy dried cocoa beans and sell them to an exporter.");
  await page.getByLabel("Starts").fill("2026-12-01");
  await page.getByLabel("Ends").fill("2026-11-01");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("The end date is before the start date.")).toBeVisible();
  await page.getByLabel("Ends").fill("2027-05-31");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Add at least one milestone.")).toBeVisible();
  await expect(page.getByText("The agreement runs from 1 Dec 2026 to 31 May 2027.")).toBeVisible();
  await page.getByLabel("Milestone 1", { exact: true }).fill("Principal repaid");
  await page.getByLabel("Due", { exact: true }).first().fill("2026-11-15");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("This is before the agreement starts, on 1 Dec 2026.")).toBeVisible();
  await page.getByLabel("Due", { exact: true }).first().fill("2027-05-31");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Open the record" }).click();
  await expect(heading(page)).toHaveText("Cocoa for export");

  await section(page, "Prices").click();
  await expect(page.getByText("so we are not showing a guess")).toBeVisible();
  await page.getByRole("link", { name: "Enter a price" }).click();
  await expect(panel(page).getByLabel("Commodity").locator("option:checked")).toHaveText("Cocoa");
  await panel(page).getByLabel("Price", { exact: true }).fill("9,500");
  await panel(page).getByLabel("Where it came from").fill("Ondo farm gate");
  await panel(page).getByLabel("Link to the source").fill("https://example.com/cocoa");
  await panel(page).getByRole("button", { name: "Save price" }).click();
  await expect(page.getByText("Price saved.")).toBeVisible();
  await expect(main(page).getByText("₦9.5m")).toBeVisible();
});

test("saving a draft twice keeps one copy of each file", async ({ page }) => {
  await as(page, "Prudent");
  await openTransaction(page, "Meridian Minerals");
  await main(page).getByRole("link", { name: "Write a report" }).first().click();
  await page.getByLabel("Title").fill("Second stockpile count");
  await page.getByLabel("Date of visit").fill("2026-12-22");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Check the 2 answers marked in red.")).toBeVisible();
  await expect(page.getByLabel("Where")).toBeFocused();
  await page.getByLabel("Where").fill("Nasarawa");
  await expect(page.getByText("Check the answer marked in red.")).toBeVisible();
  await page.getByLabel("Findings").fill("The stockpile has grown.");
  await expect(page.getByText(/marked in red/)).toHaveCount(0);
  await page
    .getByLabel("Evidence to add")
    .setInputFiles({ name: "stockpile.pdf", mimeType: "application/pdf", buffer: samplePdf(["stockpile"]) });
  const said = page.getByText("Draft saved."),
    files = page.getByRole("link", { name: /stockpile\.pdf/ });
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(said).toHaveCount(1);
  await expect(files).toHaveCount(1);
  await page.getByLabel("Findings").fill("The stockpile has grown by twenty tonnes.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(said).toHaveCount(2);
  await expect(files).toHaveCount(1);
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(files).toHaveCount(0);
  await page.getByRole("button", { name: "Save and verify" }).click();
  await expect(page.getByText(/at least one file/i).first()).toBeVisible();
});

test("a save that cannot go through keeps the report, and a big photo is made smaller", async ({ page }) => {
  await as(page, "Prudent");
  await page.setViewportSize({ width: 360, height: 780 });
  const photo = await phonePhoto(page),
    name = "WhatsApp Image 2026-12-20 at 14.32.10 (3) from the store keeper",
    limit = 4 * 1024 * 1024;
  expect(photo.length).toBeGreaterThan(limit);
  await openTransaction(page, "Horizon Trading");
  await main(page).getByRole("link", { name: "Write a report" }).first().click();
  const evidence = page.getByLabel("Evidence to add"),
    findings = page.getByLabel("Findings"),
    save = page.getByRole("button", { name: "Save draft" }),
    written = "Counted every row twice with the store keeper.";
  await page.getByLabel("Title").fill("Evening count");
  await page.getByLabel("Date of visit").fill(daysAgo(1));
  await page.getByLabel("Where").fill("Kaduna");
  await findings.fill(written);

  await test.step("a document that is too big is refused beside the file", async () => {
    const survey = Buffer.alloc(limit + 1024 * 1024, "%PDF-1.7 ");
    await evidence.setInputFiles({ name: "survey.pdf", mimeType: "application/pdf", buffer: survey });
    await save.click();
    await expect(page.getByText("Check the answer marked in red.")).toBeVisible();
    const problem = page.getByText("This file is 5.0 MB, and the limit is 4 MB. Add a smaller copy.");
    await expect(problem).toHaveCount(1);
    await expect(evidence).toBeFocused();
    const [says, bar] = [await problem.boundingBox(), await page.locator(".bar").boundingBox()];
    expect(says!.y + says!.height, "the problem is hidden behind the save bar").toBeLessThanOrEqual(bar!.y);
    await expect(findings).toHaveValue(written);
  });

  await test.step("without a connection nothing is lost", async () => {
    await evidence.setInputFiles({ name: `${name}.jpeg`, mimeType: "image/jpeg", buffer: photo });
    await fits(page);
    await expect(page.getByText(/^This photo is \d\.\d MB\. It is made smaller when you save\.$/)).toBeVisible();
    await page.context().setOffline(true);
    await save.click();
    await expect(page.getByText("You are offline, so nothing was sent.")).toBeVisible();
    await expect(findings).toHaveValue(written);
    await page.context().setOffline(false);
  });

  await test.step("a dropped connection says so, and nothing is lost", async () => {
    await page.route("**/reports/new", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
    await save.click();
    await expect(page.getByText("The connection dropped before an answer came back.")).toBeVisible();
    await expect(findings).toHaveValue(written);
    await page.unroute("**/reports/new");
  });

  await test.step("the photo is saved, smaller but still sharp", async () => {
    await save.click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
    await expect(findings).toHaveValue(written);
    await fits(page);
    const file = page.getByRole("link", { name: `${name}.jpg` });
    const saved = await (await page.request.get((await file.getAttribute("href"))!)).body();
    expect(saved.length).toBeLessThanOrEqual(limit);
    const wide = await file.getByRole("img").evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      return el.naturalWidth;
    });
    expect(wide).toBeGreaterThan(2400);
  });
});

test("a published report is amended as a new version, and both stay on record", async ({ page }) => {
  await as(page, "Prudent");
  await page.goto("/reports");
  await main(page).getByRole("link", { name: "Stockpile inspection, Nasarawa" }).click();
  await expect(heading(page)).toHaveText("Stockpile inspection, Nasarawa");
  const first = page.url();
  await page.getByRole("button", { name: "Amend this report" }).click();
  await panel(page).getByLabel("Why it needs changing").fill("The weighbridge was recalibrated.");
  await panel(page).getByRole("button", { name: "Start the amendment" }).click();
  await expect(page.getByRole("button", { name: "Save and verify" })).toBeVisible();
  await expect(page).not.toHaveURL(first);
  await page.getByLabel("Total tonnes counted so far").fill("118");
  await page.getByRole("button", { name: "Save and verify" }).click();
  await page.getByRole("button", { name: "Publish to both parties" }).click();
  await expect(page.getByText(/^Published\./)).toBeVisible();

  await as(page, "Investor B");
  await openTransaction(page, "Meridian Minerals");
  await expect(main(page).getByText("118 t", { exact: true })).toBeVisible();
  await page.goto(first);
  await expect(page.getByText("A newer version replaced this report")).toBeVisible();
  await page.getByRole("link", { name: "Open version 2" }).click();
  await expect(page.getByText("The weighbridge was recalibrated.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Amend this report" })).toHaveCount(0);
});

test("a changed agreement and a second investor reach the right people", async ({ page }) => {
  await as(page, "Prudent");
  await openTransaction(page, "Horizon Trading");
  const record = page.url().split("?")[0];
  await section(page, "Agreement").click();
  await page.getByRole("link", { name: "Change the agreement" }).click();
  await page.getByLabel("Agreed volume, in tonnes").fill("80");
  await page.getByLabel("Ends").fill("2027-03-31");
  await page.getByRole("button", { name: "Save the change" }).click();
  await expect(page.getByText("Say why the agreement is changing.")).toBeVisible();
  await expect(page.getByText("This is after the agreement ends, on 31 Mar 2027.")).toBeVisible();
  await page.getByLabel("Ends").fill("2027-04-30");
  await page.getByLabel("Reason").fill("The mill asked for more.");
  await page.getByRole("button", { name: "Save the change" }).click();
  await expect(page.getByText("Agreement changed.")).toBeVisible();
  await expect(section(page, "Agreement")).toHaveAttribute("aria-selected", "true");
  await section(page, "Money").click();
  await page.getByRole("button", { name: "Add an investor" }).click();
  await panel(page).getByLabel("Investor", { exact: true }).selectOption({ label: "Investor B" });
  await panel(page).getByLabel("Contract reference").fill("INV-B/HORIZON/02");
  await panel(page).getByLabel("Capital deployed, in naira").fill("7000000");
  await panel(page).getByRole("button", { name: "Add this investor" }).click();
  await expect(page.getByText("Investor B can see this transaction now.")).toBeVisible();

  // Advice for one investor stays between that investor, the business and Prudent.
  await section(page, "Risks").click();
  await page.getByRole("button", { name: "Raise an alert" }).click();
  await panel(page).getByLabel("What is the risk?").fill("The mill pays late");
  await panel(page).getByLabel("What you know").fill("Two other suppliers waited a month.");
  await panel(page).getByRole("button", { name: "Raise the alert" }).click();
  const risk = main(page).getByRole("article").filter({ hasText: "The mill pays late" });
  await risk.getByRole("button", { name: "Recommend an action" }).click();
  await panel(page).getByLabel("What should happen").fill("Hold the second payment.");
  await expect(panel(page).getByText("What you ask of one investor is not shown to the others.")).toBeVisible();
  await panel(page).getByLabel("Who acts").selectOption({ label: "Investor B" });
  await panel(page).getByRole("button", { name: "Share with both parties" }).click();
  await expect(risk).toContainText("Investor B: Hold the second payment.");
  await as(page, "Investor A");
  await page.goto(`${record}?tab=risks`);
  await expect(risk).toContainText("Prudent is acting on it.");
  await expect(page.getByText(/Hold the second payment|Investor B/)).toHaveCount(0);

  await as(page, "Investor B");
  await page.goto(`${record}?tab=risks`);
  await expect(risk).toContainText("Investor B: Hold the second payment.");
  await page.goto(record);
  await expect(main(page).getByText("₦7m", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Investor A")).toHaveCount(0);
  await expect(page.getByText("INV-A/HORIZON/01")).toHaveCount(0);
  await as(page, "Horizon Trading");
  await page.goto(`${record}?tab=history`);
  await expect(page.getByRole("tabpanel").getByText(/The mill asked for more/)).toBeVisible();
  await section(page, "Money").click();
  await expect(page.getByRole("tabpanel").getByRole("heading", { name: "Investor B" })).toBeVisible();
});

test("late money is flagged to the right people, until a later end is agreed", async ({ page }) => {
  await as(page, "Prudent");
  await openTransaction(page, "Meridian Minerals");
  const record = page.url().split("?")[0];
  /** Moves the end of the agreement, with its last two milestones. */
  const endOn = async (ends: string, milestones: string[]) => {
    await page.goto(`${record}/edit`);
    await page.getByLabel("Ends").fill(ends);
    for (const [i, on] of milestones.entries())
      await page
        .getByLabel("Due", { exact: true })
        .nth(i + 2)
        .fill(on);
    await page.getByLabel("Reason").fill("Both parties agreed new dates.");
    await page.getByRole("button", { name: "Save the change" }).click();
    await expect(page.getByText("Agreement changed.")).toBeVisible();
  };
  const job = main(page).getByRole("listitem").filter({ hasText: "₦50m is overdue" });
  await endOn(daysAgo(1), [daysAgo(1), daysAgo(1)]);
  await section(page, "Overview").click();
  await expect(main(page).getByText("Was due back by")).toBeVisible();
  await page.goto("/");
  await expect(job).toContainText("Meridian Minerals");

  await as(page, "Investor B");
  await expect(main(page).getByText("Meridian Minerals: ₦50m is overdue")).toBeVisible();
  await expect(main(page).getByText(/₦50m overdue since/)).toBeVisible();

  await as(page, "Prudent");
  await endOn("2027-03-31", ["2027-01-29", "2027-03-31"]);
  await section(page, "Risks").click();
  await expect(main(page).getByRole("article").filter({ hasText: "₦50m is overdue" })).toContainText("Closed");
  await page.goto("/");
  await expect(main(page).getByText("Meridian Minerals").first()).toBeVisible();
  await expect(job).toHaveCount(0);
});
