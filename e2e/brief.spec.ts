import { expect, test, type Locator, type Page } from "@playwright/test";
import { samplePdf } from "../src/server/seed";
import { as, heading, mailed, main, openTransaction, panel, section, signIn } from "./helpers";

/**
 * The assessment, requirement by requirement, on the running app. Each test is named after the line it checks.
 * The eight steps of section 6 are in workflow.spec.ts. Responsive design and contrast are in screens.spec.ts.
 */
const PEOPLE = ["Prudent", "Investor A", "Investor B", "Alpha Commodities", "Horizon Trading"] as const;
const at = {} as Record<(typeof PEOPLE)[number] | "Ondo Cocoa", Page>;
const SADE = { email: "sade@ondo-cocoa.example", password: "copper lantern river" };
test.beforeAll(async ({ browser }) => {
  for (const name of PEOPLE) {
    at[name] = await (await browser.newContext()).newPage();
    await as(at[name], name);
  }
});

const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: samplePdf([name]) });
const photo = {
  name: "store-room.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
};
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
/** Every naira amount in some text, in millions. */
const millions = (text: string) =>
  [...text.matchAll(/₦([\d.,]+)(bn|m)?/g)].map(
    ([, n, unit]) => Number(n.replace(/,/g, "")) * (unit === "bn" ? 1000 : unit === "m" ? 1 : 1e-6),
  );
const card = (page: Page, title: string) =>
  main(page)
    .locator("section.card")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const row = (within: Locator, text: string | RegExp) => within.getByRole("article").filter({ hasText: text });
const fill = async (page: Page, answers: Record<string, string>) => {
  for (const [label, value] of Object.entries(answers)) await page.getByLabel(label, { exact: true }).fill(value);
};
const missing = (page: Page) => expect(page.getByText("We could not find that")).toBeVisible();
const enterPrice = async (page: Page, commodity: string, price: string, asOf: string, source: string) => {
  await page.goto("/market?do=enter");
  await panel(page).getByLabel("Commodity").selectOption({ label: commodity });
  await panel(page).getByLabel("Price", { exact: true }).fill(price);
  await panel(page).getByLabel("Date of the price").fill(asOf);
  await panel(page).getByLabel("Where it came from").fill(source);
  await panel(page).getByLabel("Link to the source").fill("https://example.com/prices");
  await panel(page).getByRole("button", { name: "Save price" }).click();
  await expect(page.getByText("Price saved.")).toBeVisible();
};

test.describe("5. Sample transaction data", () => {
  test("the three transactions have the figures in the table", async () => {
    const page = at.Prudent;
    await page.goto("/transactions");
    for (const [owner, ...words] of [
      ["Alpha Commodities", "Investor A", "sesame", "₦20m of ₦100m", "₦80m outstanding"],
      ["Horizon Trading", "Investor A", "soybeans", "₦0 of ₦50m", "₦50m outstanding"],
      ["Meridian Minerals", "Investor B", "lithium", "₦10m of ₦60m", "₦50m outstanding"],
    ])
      for (const w of words) await expect(row(main(page), owner)).toContainText(w);
  });

  test("Alpha: 80 of 100 tonnes against a 10% limit gives a 20% shortfall alert by itself", async () => {
    const page = at["Alpha Commodities"];
    await openTransaction(page, "Sesame for export, Kano");
    await expect(main(page).getByText("counted of 100 t agreed")).toBeVisible();
    await expect(main(page).getByText("80 t", { exact: true }).first()).toBeVisible();
    await section(page, "Risks").click();
    const alert = row(main(page), "Procurement is 20% short");
    await expect(alert).toContainText(
      "Prudent counted 80 t on 14 Dec 2026, against 100 t due. The agreed limit is 10%.",
    );
    await expect(alert).toContainText("Raised automatically");
  });

  test("Investor A starts with 130m outstanding, and Investor B with 50m", async () => {
    for (const [who, amount] of [
      ["Investor A", "₦130m"],
      ["Investor B", "₦50m"],
    ] as const) {
      await at[who].goto("/");
      await expect(heading(at[who])).toContainText(amount);
    }
  });
});

test.describe("3A. Prudent management portal", () => {
  test("1. creates and manages investee profiles and transaction records", async () => {
    const page = at.Prudent;
    await page.goto("/businesses");
    await page.getByRole("button", { name: "Add a business" }).click();
    await panel(page).getByLabel("Name", { exact: true }).fill("Ondo Cocoa");
    await panel(page).getByRole("button", { name: "Add this business" }).click();
    await main(page).getByRole("link", { name: "Ondo Cocoa" }).click();
    await page.getByRole("button", { name: "Edit details" }).click();
    await panel(page).getByLabel("Town or city").fill("Akure");
    await panel(page).getByRole("button", { name: "Save changes" }).click();
    await expect(card(page, "Details")).toContainText("Akure");

    await page.goto("/transactions/new");
    await page.getByLabel("Investee", { exact: true }).selectOption({ label: "Ondo Cocoa" });
    await page.getByLabel("Investor", { exact: true }).selectOption({ label: "Investor B" });
    await fill(page, { "Contract reference": "INV-B/ONDO/01", "Capital deployed, in naira": "12000000" });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Not in the list? Add it" }).locator("visible=true").click();
    await panel(page).getByLabel("Name", { exact: true }).fill("Cocoa");
    await panel(page).getByLabel("What its price describes").fill("Dried cocoa beans, farm gate, Ondo");
    await panel(page).getByRole("button", { name: "Add this commodity" }).click();
    await expect(panel(page)).toHaveCount(0);
    await fill(page, {
      "Short title": "Cocoa beans for export",
      "Agreed volume, in tonnes": "10",
      "Commercial activity": "Buy dried cocoa beans in Ondo and sell them to an exporter.",
      Starts: daysAgo(20),
      Ends: daysAgo(-120),
      "Buying price per tonne, in naira": "1000000",
      "Planned selling price per tonne": "1400000",
    });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Milestone 1", { exact: true }).fill("Beans in the store");
    await page.getByLabel("Due", { exact: true }).first().fill(daysAgo(-30));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Open the record" }).click();
    await expect(heading(page)).toHaveText("Cocoa beans for export");
  });

  test("2. links a transaction to its investors and its investee", async ({ browser }) => {
    const page = at.Prudent;
    await openTransaction(page, "Ondo Cocoa");
    await section(page, "Money").click();
    await page.getByRole("button", { name: "Add an investor" }).click();
    await panel(page).getByLabel("Investor", { exact: true }).selectOption({ label: "Investor A" });
    await panel(page).getByLabel("Contract reference").fill("INV-A/ONDO/01");
    await panel(page).getByLabel("Capital deployed, in naira").fill("4000000");
    await panel(page).getByRole("button", { name: "Add this investor" }).click();
    await expect(page.getByText("Investor A can see this transaction now.")).toBeVisible();

    await page.goto("/businesses");
    await main(page).getByRole("link", { name: "Ondo Cocoa" }).click();
    await page.getByRole("button", { name: "Invite someone" }).click();
    await panel(page).getByLabel("Name").fill("Sade Ojo");
    await panel(page).getByLabel("Email").fill(SADE.email);
    await panel(page).getByRole("button", { name: "Make the invitation" }).click();
    const owner = (at["Ondo Cocoa"] = await (await browser.newContext()).newPage());
    await owner.goto(await panel(page).getByLabel("One-time link").inputValue());
    await fill(owner, { Password: SADE.password, "Confirm password": SADE.password });
    await owner.getByRole("button", { name: "Create my account" }).click();
    await expect(heading(owner)).toContainText("₦16m");

    // Each investor sees its own share, and nothing about the other one.
    for (const [who, mine, other] of [
      ["Investor A", "₦4m", "Investor B"],
      ["Investor B", "₦12m", "Investor A"],
    ] as const) {
      await openTransaction(at[who], "Ondo Cocoa");
      await expect(main(at[who]).getByText(mine, { exact: true }).first()).toBeVisible();
      await expect(at[who].getByText(other)).toHaveCount(0);
    }
  });

  test("3. records values, commodities, commercial activities, timelines and milestones", async () => {
    const page = at.Prudent;
    await openTransaction(page, "Ondo Cocoa");
    await section(page, "Agreement").click();
    for (const words of [
      "Buy dried cocoa beans in Ondo",
      "Cocoa",
      "10 t",
      "₦1m a tonne",
      "₦1.4m a tonne",
      "more than 10%",
    ])
      await expect(card(page, "What was agreed")).toContainText(words);
    await expect(card(page, "Milestones")).toContainText("Beans in the store");
  });

  test("4 and 5. records findings, with documents, photographs and inspection reports", async () => {
    const page = at.Prudent;
    await openTransaction(page, "Ondo Cocoa");
    await main(page).getByRole("link", { name: "Write a report" }).first().click();
    await fill(page, {
      Title: "First store visit, Akure",
      "Date of visit": daysAgo(2),
      Where: "Akure",
      "Total tonnes counted so far": "9.5",
      Findings: "We counted 190 bags of 50 kg. The beans were dry.",
    });
    await page
      .getByLabel("Evidence to add")
      .setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("not really a PDF") });
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("notes.pdf is not a PDF, JPEG, PNG or WebP file.")).toBeVisible();
    await page.getByLabel("Evidence to add").setInputFiles([pdf("inspection-report.pdf"), photo]);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("link", { name: /inspection-report\.pdf/ })).toBeVisible();
    await expect(page.getByRole("img", { name: "Evidence: store-room.png" })).toBeVisible();
  });

  test("6. prepares, verifies and publishes reports", async () => {
    const page = at.Prudent;
    await page.goto("/reports");
    await main(page).getByRole("link", { name: "First store visit, Akure" }).click();
    await page.getByRole("button", { name: "Save and verify" }).click();
    await page.getByRole("button", { name: "Publish to both parties" }).click();
    await expect(
      page.getByText(/^Published\. Ondo Cocoa and .* can see it now\. Nothing is outside the agreed limits\./),
    ).toBeVisible();
    // Five percent short is inside the ten percent limit, so it is an early sign and not an alert.
    await section(page, "Risks").click();
    await expect(main(page).getByText("The last count was 5% short")).toBeVisible();
  });

  test("7. records repayments and follows what is still owed", async () => {
    const page = at.Prudent,
      owed = async (who: "Prudent" | "Investor A") => {
        await at[who].goto("/");
        const text = await (
          who === "Prudent" ? main(page).getByRole("region", { name: /^Outstanding across/ }) : heading(at[who])
        ).innerText();
        return millions(text)[0];
      };
    const before = [await owed("Prudent"), await owed("Investor A")];
    await openTransaction(page, "Horizon Trading");
    await page.getByRole("button", { name: "Record a repayment" }).click();
    await panel(page).getByLabel("Amount, in naira").fill("5000000");
    await panel(page).getByLabel("Date paid").fill(daysAgo(1));
    await panel(page).getByLabel("Bank reference").fill("HORIZON-1");
    await panel(page).getByRole("button", { name: "Record repayment" }).click();
    await expect(page.getByText(/Repayment recorded\. ₦45m/)).toBeVisible();
    expect([await owed("Prudent"), await owed("Investor A")]).toEqual(before.map((n) => n - 5));
  });

  test("8. identifies risks and raises alerts, by itself and by hand", async () => {
    const page = at.Prudent;
    const setLimit = async (limit: string) => {
      await openTransaction(page, "Alpha Commodities");
      await section(page, "Agreement").click();
      await page.getByRole("link", { name: "Change the agreement" }).click();
      await fill(page, { "Goods short by more than, %": limit, Reason: "Both parties agreed a new limit." });
      await page.getByRole("button", { name: "Save the change" }).click();
      await expect(page.getByText("Agreement changed.")).toBeVisible();
      await section(page, "Risks").click();
    };
    await setLimit("25");
    await expect(row(card(page, "Closed"), "Procurement is 20% short")).toBeVisible();
    await expect(main(page).getByText("The last count was 20% short")).toBeVisible();
    await setLimit("10");
    await expect(row(main(page), "Procurement is 20% short").filter({ hasText: "High risk" })).toContainText(
      "Raised automatically",
    );

    await openTransaction(page, "Horizon Trading");
    await section(page, "Risks").click();
    await page.getByRole("button", { name: "Raise an alert" }).click();
    await panel(page).getByLabel("What is the risk?").fill("Road to the store is flooded");
    await panel(page).getByLabel("What you know").fill("Trucks cannot reach the aggregation centre this week.");
    await panel(page).getByLabel("How serious is it?").selectOption("high");
    await panel(page).getByRole("button", { name: "Raise the alert" }).click();
    await expect(row(main(page), "Road to the store is flooded")).toContainText("Raised by Prudent");
  });

  test("9. gives recommendations to investors and investees", async () => {
    const page = at.Prudent;
    await openTransaction(page, "Horizon Trading");
    await section(page, "Risks").click();
    await row(main(page), "Road to the store is flooded").getByRole("button", { name: "Recommend an action" }).click();
    await panel(page).getByLabel("What should happen").fill("Move deliveries to the northern road.");
    await panel(page).getByLabel("Who acts").selectOption("Horizon Trading");
    await panel(page).getByRole("button", { name: "Share with both parties" }).click();
    await expect(page.getByText("Recommendation shared with both parties.")).toBeVisible();
    for (const [who, email] of [
      ["Horizon Trading", "office@horizon.example"],
      ["Investor A", "team@investor-a.example"],
    ] as const) {
      await openTransaction(at[who], who === "Investor A" ? "Horizon Trading" : "Soybeans for local crushers");
      await expect(main(at[who]).getByText("Move deliveries to the northern road.").first()).toBeVisible();
      await mailed(email, "What Prudent recommends: Horizon Trading, PM-0002");
    }
  });

  test("10. keeps a history of monitoring and performance", async () => {
    const page = at.Prudent;
    await openTransaction(page, "Alpha Commodities");
    await section(page, "History").click();
    const history = page.getByRole("tabpanel").getByRole("listitem");
    for (const words of [
      "Opened the record for Alpha Commodities",
      "Published “Warehouse count, Kano”",
      "Recorded a principal repayment of ₦20m",
      "Raised an alert automatically: Procurement is 20% short",
      "volume limit from 25% to 10%",
    ])
      await expect(history.filter({ hasText: words }).first()).toContainText(/\d{1,2} \w{3} \d{4}, \d{2}:\d{2}/);
    await page.goto("/activity");
    await expect(main(page).getByText("Recorded a principal repayment of ₦5m").first()).toBeVisible();
  });
});

test.describe("3B. Investor portal", () => {
  test("1. a dashboard that brings the whole portfolio together", async () => {
    const page = at["Investor A"];
    await page.goto("/");
    await expect(heading(page)).toContainText("₦");
    const parts = await main(page).locator("section").first().getByRole("listitem").allInnerTexts();
    const still = parts.filter((p) => !p.includes("Back with you")).reduce((n, p) => n + millions(p)[0], 0),
      back = millions(parts.find((p) => p.includes("Back with you"))!)[0];
    expect(millions(await heading(page).innerText())[0]).toBeCloseTo(still, 2);
    await expect(
      main(page).getByText(
        new RegExp(`You put ₦${still + back}m into ${parts.length - 1} transactions, and ₦${back}m has come back`),
      ),
    ).toBeVisible();
    for (const title of ["Your investments", "Latest verified reports", "Market prices"])
      await expect(main(page).getByRole("heading", { name: title })).toBeVisible();
  });

  test("2. the records shared under its agreements, and only those", async () => {
    const page = at["Investor A"];
    await page.goto("/transactions");
    await expect(main(page).getByRole("article")).toHaveCount(3);
    await expect(main(page).getByText("Meridian Minerals")).toHaveCount(0);
    await openTransaction(page, "Alpha Commodities");
    await expect(main(page).getByText("Can read it under contract INV-A/ALPHA/01", { exact: true })).toBeVisible();
  });

  test("3. progress against agreed milestones", async () => {
    const page = at["Investor A"];
    await openTransaction(page, "Alpha Commodities");
    const steps = card(page, "Timeline");
    await expect(
      steps.getByRole("listitem").filter({ hasText: "Buying agents funded" }).locator("visible=true"),
    ).toContainText("Confirmed");
    await expect(
      steps.getByRole("listitem").filter({ hasText: "Goods sold and principal repaid" }).locator("visible=true"),
    ).toContainText("26 Feb 2027");
    await expect(steps).toContainText("1 of 4 milestones confirmed");
  });

  test("4. capital deployed, repayments and outstanding exposure", async () => {
    const page = at["Investor A"];
    await openTransaction(page, "Alpha Commodities");
    await section(page, "Money").click();
    await expect(card(page, "Investor A")).toContainText("₦80m outstanding");
    await expect(card(page, "Investor A")).toContainText("₦20m of ₦100m");
    await expect(card(page, "Repayments")).toContainText("₦20,000,000");
    await expect(card(page, "Repayments")).toContainText("ALPHA-REP-01");
  });

  test("5. verified reports with their evidence, and no drafts", async () => {
    const page = at["Investor A"];
    await page.goto("/reports");
    await expect(main(page).getByText("First supplier visit, Kaduna")).toHaveCount(0);
    await main(page).getByRole("link", { name: "First store visit, Akure" }).click();
    await expect(main(page).getByText("We counted 190 bags of 50 kg.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Evidence: store-room.png" })).toBeVisible();
    const file = await page.request.get(
      (await page.getByRole("link", { name: /inspection-report\.pdf/ }).getAttribute("href"))!,
    );
    expect([file.status(), file.headers()["content-type"]]).toEqual([200, "application/pdf"]);
  });

  test("6. market prices for its own transactions", async () => {
    for (const [who, own, others] of [
      ["Investor A", ["Sesame", "Soybeans"], ["Lithium"]],
      ["Investor B", ["Lithium"], ["Sesame", "Soybeans"]],
    ] as const) {
      await at[who].goto("/market");
      for (const name of own) await expect(at[who].getByRole("heading", { name, exact: true })).toBeVisible();
      for (const name of others) await expect(at[who].getByRole("heading", { name, exact: true })).toHaveCount(0);
    }
  });

  test("7. emerging risks in the portfolio and in each transaction", async () => {
    const page = at["Investor A"];
    await page.goto("/risks");
    const early = card(page, "Early signs");
    await expect(early.getByText(/\d+% of your outstanding capital is with Alpha Commodities/)).toBeVisible();
    await expect(early.getByText("The last count was 5% short")).toBeVisible();
  });

  test("8. risk alerts and Prudent’s recommendations", async () => {
    const page = at["Investor A"];
    await mailed("team@investor-a.example", "High risk: Procurement is 20% short, Alpha Commodities");
    await page.goto("/risks");
    await expect(row(main(page), "Procurement is 20% short").first()).toBeVisible();
    await expect(row(main(page), "Road to the store is flooded")).toContainText(
      "Horizon Trading: Move deliveries to the northern road.",
    );
    await page.goto("/");
    await expect(main(page).getByText("Alpha Commodities: Procurement is 20% short")).toBeVisible();
  });
});

test.describe("3C. Investee portal", () => {
  test("1. every record that belongs to the business, and nobody else’s", async () => {
    for (const [who, title] of [
      ["Alpha Commodities", "Sesame for export, Kano"],
      ["Horizon Trading", "Soybeans for local crushers"],
    ] as const) {
      await at[who].goto("/transactions");
      await expect(main(at[who]).getByRole("article")).toHaveCount(1);
      await expect(main(at[who]).getByRole("link", { name: title })).toBeVisible();
    }
  });

  test("2. the reports and evidence Prudent recorded", async () => {
    const page = at["Alpha Commodities"];
    await page.goto("/reports");
    await main(page).getByRole("link", { name: "Warehouse count, Kano" }).click();
    await expect(main(page).getByText("We counted 1,600 bags of 50 kg")).toBeVisible();
    expect(
      (
        await page.request.get((await main(page).getByRole("link", { name: /\.pdf/ }).first().getAttribute("href"))!)
      ).status(),
    ).toBe(200);
  });

  test("3 and 4. performance against milestones, and what is still owed", async () => {
    const page = at["Alpha Commodities"];
    await page.goto("/");
    await expect(heading(page)).toHaveText(/₦80m\s*left to repay/);
    await expect(main(page).getByText("₦20m of ₦100m")).toBeVisible();
    await expect(main(page).getByText(/80\st counted\s+of 100\st\. 20% short/)).toBeVisible();
    await expect(main(page).getByText("Full volume in warehouse").locator("visible=true").first()).toBeVisible();
    await openTransaction(page, "Sesame for export, Kano");
    await expect(card(page, "What you owe")).toContainText("26 Feb 2027");
  });

  test("5. its risks and what to do about them", async () => {
    await at["Horizon Trading"].goto("/");
    const todo = card(at["Horizon Trading"], "What to put right");
    await expect(todo).toContainText("Road to the store is flooded");
    await expect(todo).toContainText("Horizon Trading: Move deliveries to the northern road.");
  });

  test("6. which investors can see its records", async () => {
    await at["Alpha Commodities"].goto("/");
    const readers = card(at["Alpha Commodities"], "Who can see your records");
    await expect(readers).toContainText("Investor A");
    await expect(readers).toContainText(
      "under contract INV-A/ALPHA/01. Access cannot be withdrawn while you owe them money.",
    );
    await expect(readers.getByText("Investor B")).toHaveCount(0);
  });

  test("it never writes, verifies or publishes anything", async () => {
    const page = at["Alpha Commodities"];
    await openTransaction(page, "Sesame for export, Kano");
    const record = page.url().split("?")[0];
    for (const tab of ["Overview", "Reports", "Risks", "Money", "Prices", "Agreement", "History"]) {
      await section(page, tab).click();
      await expect(
        main(page).getByRole("link", { name: /Write a report|Change the agreement|Enter a price/ }),
      ).toHaveCount(0);
      await expect(
        main(page).getByRole("button", {
          name: /Record|Raise|Recommend|Close alert|Add an investor|End access|Publish|verify/i,
        }),
      ).toHaveCount(0);
    }
    for (const path of [`${record}/reports/new`, `${record}/edit`, "/transactions/new", "/businesses", "/team"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/:\d+\/$/);
    }
  });
});

test.describe("3D. Data ownership and access control", () => {
  test("the business owns the record, Prudent keeps it, and the contract gives the investor access", async () => {
    await openTransaction(at["Investor A"], "Alpha Commodities");
    await section(at["Investor A"], "Agreement").click();
    const readers = main(at["Investor A"]).getByRole("listitem");
    await expect(readers.filter({ hasText: "Owns it" })).toContainText("Alpha Commodities");
    await expect(readers.filter({ hasText: "Can read it under contract INV-A/ALPHA/01" })).toContainText(
      "This cannot be withdrawn while money is owed.",
    );
    await expect(readers.filter({ hasText: "Collects, checks and publishes it" })).toContainText("Prudent");
  });

  test("nobody can open a record, report or file that is not theirs, even with its address", async () => {
    const own = at["Investor A"];
    await openTransaction(own, "Alpha Commodities");
    const record = own.url().split("?")[0];
    await section(own, "Reports").click();
    await main(own).getByRole("link", { name: "Warehouse count, Kano" }).locator("visible=true").click();
    await expect(heading(own)).toHaveText("Warehouse count, Kano");
    const report = own.url(),
      file = (await main(own).getByRole("link", { name: /\.pdf/ }).first().getAttribute("href"))!;
    for (const who of ["Investor B", "Horizon Trading"] as const) {
      for (const path of [record, report]) {
        await at[who].goto(path);
        await missing(at[who]);
        await expect(at[who].getByText("Sesame for export")).toHaveCount(0);
      }
      expect((await at[who].request.get(file)).status()).toBe(404);
    }
  });

  test("access cannot be ended while money is owed. Once it is repaid, only Prudent can end it", async ({
    browser,
  }) => {
    // After a failed test the browser starts again, so this may have to sign in first.
    if (!at["Ondo Cocoa"]) {
      at["Ondo Cocoa"] = await (await browser.newContext()).newPage();
      await signIn(at["Ondo Cocoa"], SADE.email, SADE.password);
      await at["Ondo Cocoa"].waitForURL("/");
    }
    const page = at.Prudent,
      owner = at["Ondo Cocoa"];
    await openTransaction(page, "Ondo Cocoa");
    const record = page.url().split("?")[0];
    await section(page, "Money").click();
    await expect(page.getByRole("button", { name: "End access" })).toHaveCount(0);
    await page.getByRole("button", { name: "Record a repayment" }).click();
    await panel(page).getByLabel("Paid to").selectOption({ label: "Investor A" });
    await panel(page).getByLabel("Amount, in naira").fill("4000000");
    await panel(page).getByLabel("Date paid").fill(daysAgo(0));
    await panel(page).getByLabel("Bank reference").fill("ONDO-A-1");
    await panel(page).getByRole("button", { name: "Record repayment" }).click();
    await expect(page.getByRole("button", { name: "End access" })).toHaveCount(1);
    await owner.goto(`${record}?tab=money`);
    await expect(card(owner, "Investor A")).toContainText("Repaid in full");
    await expect(owner.getByRole("button", { name: "End access" })).toHaveCount(0);

    await at["Investor A"].goto(record);
    await expect(heading(at["Investor A"])).toHaveText("Cocoa beans for export");
    await page.getByRole("button", { name: "End access" }).click();
    await panel(page).getByRole("button", { name: "Yes, end access" }).click();
    await expect(card(page, "Investor A")).toContainText("Access ended");
    await at["Investor A"].goto(record);
    await missing(at["Investor A"]);
    for (const who of ["Investor B", "Ondo Cocoa"] as const) {
      await at[who].goto(record);
      await expect(heading(at[who])).toHaveText("Cocoa beans for export");
    }
  });
});

test.describe("4. Commodity pricing", () => {
  test("mandatory: prices come from a real outside source", async () => {
    const page = at.Prudent;
    await page.goto("/market");
    await page.getByRole("button", { name: "Check prices now" }).click();
    await expect(page.getByText("Checked every source.")).toBeVisible({ timeout: 40_000 });
    const sources = card(page, "Price sources").getByRole("listitem");
    for (const name of ["Yahoo Finance", "Mansa Markets", "MetalCharts", "API Ninjas", "ExchangeRate-API"])
      await expect(sources.filter({ hasText: name })).toHaveCount(1);
    const yahoo = sources.filter({ hasText: "Yahoo Finance" });
    test.skip(
      (await yahoo.innerText()).includes("Could not be reached"),
      "Yahoo Finance could not be reached from this computer",
    );
    await expect(yahoo).toContainText("Working");
    await expect(yahoo).toContainText(/Checked \d{1,2} \w{3} \d{4}, \d{2}:\d{2}/);
  });

  test("mandatory: price, currency, unit, source and time, next to the transaction", async () => {
    const page = at["Investor A"];
    await openTransaction(page, "Horizon Trading");
    await section(page, "Prices").click();
    test.skip(
      await page.getByText("No price yet").isVisible(),
      "No soybean source could be reached from this computer",
    );
    const from = card(page, "Where this price comes from");
    await expect(from).toContainText(/Quoted as\s*[\d,.]+¢ per bushel/);
    await expect(from.getByRole("link")).toHaveAttribute("href", /^https:/);
    await expect(from).toContainText(/Last updated\s*\d{1,2} \w{3} \d{4}, \d{2}:\d{2}/);
    await expect(from).toContainText(/Exchange rate\s*₦[\d,]+ to \$1/);
    await expect(main(page).getByText("a tonne", { exact: true }).locator("visible=true").first()).toBeVisible();
  });

  test("mandatory: a missing or outdated price is said plainly, and never used", async () => {
    const page = at.Prudent;
    await openTransaction(page, "Ondo Cocoa");
    await section(page, "Prices").click();
    await expect(page.getByText("so we are not showing a guess")).toBeVisible();
    await enterPrice(page, "Cocoa", "1300", daysAgo(15), "Ondo farm gate");
    await at["Investor B"].goto("/market");
    await expect(at["Investor B"].getByText(/^Outdated, /).first()).toBeVisible();
    await openTransaction(at["Investor B"], "Ondo Cocoa");
    await section(at["Investor B"], "Prices").click();
    const trade = card(at["Investor B"], "What it means for this trade");
    await expect(trade).toContainText("The latest price is out of date, so today’s margin is not shown.");
    await expect(trade.getByText("Margin if sold now")).toHaveCount(0);
    await page.goto("/");
    await expect(main(page).getByText("The cocoa price is out of date")).toBeVisible();
  });

  test("desirable: history chart, and the figures behind it", async () => {
    const page = at.Prudent;
    await page.goto("/market");
    const chart = page.getByRole("slider", { name: /^Soybeans price over time/ });
    test.skip(!(await chart.count()), "Yahoo Finance could not be reached from this computer");
    await expect(chart).toBeVisible();
    await page.getByText("See the figures as a table").first().click();
    expect(await page.getByRole("table").first().getByRole("row").count()).toBeGreaterThan(20);
  });

  test("desirable: compared with the buying and planned selling price, with live margin and exposure", async () => {
    await enterPrice(at.Prudent, "Cocoa", "1200", daysAgo(0), "Ondo farm gate");
    const page = at["Investor B"];
    await page.goto("/market");
    const deal = main(page).getByRole("listitem").filter({ hasText: "Cocoa beans for export" });
    for (const words of [
      /Bought at\s*₦1m a tonne/,
      /Plan to sell at\s*₦1\.4m a tonne/,
      /Margin if sold now\s*₦200,000 \(16\.7%\)/,
    ])
      await expect(deal).toContainText(words);
    await openTransaction(page, "Ondo Cocoa");
    await section(page, "Prices").click();
    const trade = card(page, "What it means for this trade");
    await expect(trade).toContainText(/Value of the 9\.5\st counted\s*₦11\.4m/);
    await expect(trade).toContainText(/If the price falls 10%\s*₦1\.14m less/);
    await expect(trade).toContainText("The price can fall 16.7% before a sale only covers what the goods cost.");
  });

  test("desirable: an alert when the price falls too far", async () => {
    await enterPrice(at.Prudent, "Sesame", "1400", daysAgo(10), "Kano grain market");
    await enterPrice(at.Prudent, "Sesame", "1200", daysAgo(0), "Kano grain market");
    await mailed("office@alpha.example", "Watch: Market price is down 14.3%, Alpha Commodities");
    for (const who of ["Investor A", "Alpha Commodities"] as const) {
      await at[who].goto("/risks");
      const alert = row(main(at[who]), "Market price is down 14.3%");
      await expect(alert).toContainText("The agreed limit is 10%.");
      await expect(alert).toContainText("Raised automatically");
    }
  });
});

test.describe("6. Records", () => {
  test("a draft changes nothing for the parties", async () => {
    for (const [who, business] of [
      ["Investor A", "Horizon Trading"],
      ["Horizon Trading", "Soybeans for local crushers"],
    ] as const) {
      await openTransaction(at[who], business);
      await expect(main(at[who]).getByText("No count has been published yet").first()).toBeVisible();
      await expect(main(at[who]).getByText("Nothing published yet")).toBeVisible();
    }
    await at.Prudent.goto("/reports");
    await expect(row(main(at.Prudent), "First supplier visit, Kaduna")).toContainText("Draft");
  });

  test("a published report shows who wrote, verified and published it, and when", async () => {
    const page = at["Alpha Commodities"];
    await page.goto("/reports");
    await main(page).getByRole("link", { name: "Warehouse count, Kano" }).click();
    const steps = page.getByRole("list", { name: "Progress of this report" }).getByRole("listitem");
    for (const step of ["Draft", "Verified", "Published"])
      await expect(steps.filter({ hasText: step })).toContainText(/Tola Adeyemi\s*\d{1,2} \w{3} \d{4}, \d{2}:\d{2}/);
  });
});

test.describe("7. Technical requirements", () => {
  test("wrong input is caught, explained and kept", async () => {
    const page = at.Prudent;
    await openTransaction(page, "Meridian Minerals");
    await page.getByRole("button", { name: "Record a repayment" }).click();
    await panel(page).getByLabel("Amount, in naira").fill("70000000");
    await panel(page).getByLabel("Date paid").fill(daysAgo(1));
    await panel(page).getByLabel("Bank reference").fill("TOO-MUCH");
    await panel(page).getByRole("button", { name: "Record repayment" }).click();
    await expect(panel(page).getByText("That is more than the ₦50m still outstanding.")).toBeVisible();
    await expect(panel(page).getByLabel("Bank reference")).toHaveValue("TOO-MUCH");
    for (const path of ["/transactions/nothing-here", "/nothing-here"]) {
      const answer = await page.goto(path);
      expect(answer!.status()).toBeLessThan(500);
      await expect(page.getByRole("link", { name: /home page|dashboard/i })).toBeVisible();
    }
  });

  test("activity is tracked with a name and a time, and clients never see internal steps", async () => {
    await at.Prudent.goto("/activity");
    const entry = (page: Page, words: string) => main(page).getByRole("listitem").filter({ hasText: words }).first();
    await expect(entry(at.Prudent, "Drafted “First store visit, Akure”")).toContainText("Tola Adeyemi");
    await expect(entry(at.Prudent, "Drafted “First store visit, Akure”")).toContainText("Only Prudent sees this");
    await at["Investor B"].goto("/activity");
    await expect(entry(at["Investor B"], "Published “First store visit, Akure”")).toContainText(
      /Tola Adeyemi, \d{1,2} \w{3} \d{4}/,
    );
    await expect(main(at["Investor B"]).getByText("Drafted")).toHaveCount(0);
    await expect(main(at["Investor B"]).getByText("Investor A")).toHaveCount(0);
  });
});
