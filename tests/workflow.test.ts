import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { today } from "@/lib/format";
import {
  countWaiting,
  getEvidenceFile,
  getTransaction,
  listActivity,
  listMarkets,
  listReports,
  listRisks,
  listTransactions,
} from "@/server/read";
import { samplePdf } from "@/server/seed";
import * as svc from "@/server/services";
import { world } from "./helpers";

type W = Awaited<ReturnType<typeof world>>;
const M = 100 * 1_000_000;
const pdf = [{ name: "count.pdf", bytes: samplePdf(["test"]) }];
const find = async (w: W, who: W["a"], owner: string) =>
  (await listTransactions(w.db, who)).find((t) => t.owner.name === owner)!;

describe("sample data from the brief", () => {
  let w: W;
  beforeAll(async () => {
    w = await world();
  });
  const exposure = async (v: W["a"]) => (await listTransactions(w.db, v)).reduce((n, t) => n + t.outstanding, 0);
  it("gives Investor A ₦130m and Investor B ₦50m outstanding", async () => {
    expect(await exposure(w.a)).toBe(130 * M);
    expect(await exposure(w.b)).toBe(50 * M);
  });
  it("raised Alpha's 20% shortfall by itself, and nothing else", async () => {
    expect((await find(w, w.a, "Alpha Commodities")).alerts).toMatchObject([
      { kind: "procurement_shortfall", measuredPct: 20, thresholdPct: 10, status: "open" },
    ]);
    expect((await listTransactions(w.db, w.desk)).flatMap((t) => t.alerts)).toHaveLength(1);
  });
});

describe("who can see what", () => {
  let w: W;
  beforeAll(async () => {
    w = await world();
  });
  it("limits lists to each party", async () => {
    const names = async (v: W["a"]) => (await listTransactions(w.db, v)).map((t) => t.owner.name).sort();
    expect(await names(w.a)).toEqual(["Alpha Commodities", "Horizon Trading"]);
    expect(await names(w.b)).toEqual(["Meridian Minerals"]);
    expect(await names(w.alpha)).toEqual(["Alpha Commodities"]);
  });
  it("refuses a direct link to someone else's record, file or price", async () => {
    const alpha = await find(w, w.a, "Alpha Commodities");
    expect(await getTransaction(w.db, w.b, alpha.id)).toBeNull();
    expect(await getTransaction(w.db, w.horizon, alpha.id)).toBeNull();
    expect(await getTransaction(w.db, w.b, "nonsense")).toBeNull();
    const file = (await getTransaction(w.db, w.a, alpha.id))!.reports[0].evidence[0].id;
    expect(await getEvidenceFile(w.db, w.a, file)).not.toBeNull();
    expect(await getEvidenceFile(w.db, w.b, file)).toBeNull();
    expect((await listMarkets(w.db, w.b)).map((m) => m.commodity.slug)).toEqual(["lithium"]);
  });
  it("shows a client with no transactions yet every price Prudent follows", async () => {
    const [newcomer] = await w.db
      .insert(s.organisations)
      .values({
        name: "Newcomer Capital",
        kind: "investor",
        sector: "Finance",
        location: "Lagos",
        checkedAt: new Date(),
      })
      .returning();
    expect((await listMarkets(w.db, { ...w.b, orgId: newcomer.id })).map((m) => m.commodity.slug)).toEqual([
      "lithium",
      "sesame",
      "soybeans",
    ]);
  });
  it("lists history newest first, even for entries saved in the same moment, and never lets it be edited", async () => {
    const t = await find(w, w.desk, "Alpha Commodities"),
      actions = (await getTransaction(w.db, w.desk, t.id))!.history.map((h) => h.action);
    expect(actions).toEqual([
      "repayment.recorded",
      "alert.raised",
      "report.published",
      "report.verified",
      "report.drafted",
      "transaction.created",
    ]);
    expect((await listActivity(w.db, w.alpha)).map((h) => h.action)).toEqual([
      "repayment.recorded",
      "alert.raised",
      "report.published",
      "transaction.created",
    ]);
    const why = async (job: Promise<unknown>) => {
      try {
        await job;
        return "allowed";
      } catch (e) {
        return `${(e as Error).message} ${((e as Error).cause as Error | undefined)?.message}`;
      }
    };
    expect(await why(w.db.update(s.auditLog).set({ summary: "Nothing happened" }))).toContain(
      "never changed or removed",
    );
    expect(await why(w.db.delete(s.auditLog))).toContain("never changed or removed");
  });
  it("hides drafts, their files and internal history from clients", async () => {
    const id = (await find(w, w.a, "Horizon Trading")).id,
      staff = (await getTransaction(w.db, w.desk, id))!;
    for (const v of [w.a, w.horizon]) {
      const t = (await getTransaction(w.db, v, id))!;
      expect(t.reports).toHaveLength(0);
      expect(t.verifiedTonnes).toBeNull();
      expect(t.history.some((h) => h.internal)).toBe(false);
      expect(await getEvidenceFile(w.db, v, staff.reports[0].evidence[0].id)).toBeNull();
    }
  });
  it("keeps the lists of reports, risks and activity inside the same limits", async () => {
    const titles = async (v: W["a"]) => (await listReports(w.db, v)).map((r) => r.title);
    expect(await titles(w.a)).toEqual(["Warehouse count, Kano"]);
    expect(await titles(w.b)).toEqual(["Stockpile inspection, Nasarawa"]);
    expect(await titles(w.horizon)).toEqual([]);
    expect(await titles(w.desk)).toHaveLength(3);
    expect((await listRisks(w.db, w.a)).map((r) => r.owner)).toEqual(["Alpha Commodities"]);
    expect(await listRisks(w.db, w.b)).toEqual([]);
    for (const v of [w.a, w.b, w.alpha, w.horizon])
      for (const h of await listActivity(w.db, v)) {
        expect(h.internal).toBe(false);
        expect(h.transactionId).toBeTruthy();
      }
    expect((await listActivity(w.db, w.b)).every((h) => h.transaction === "Lithium ore from Nasarawa")).toBe(true);
    expect((await listActivity(w.db, w.desk)).some((h) => h.internal)).toBe(true);
    expect(await countWaiting(w.db, w.a)).toEqual({ risks: 1, reports: 0, businesses: 0 });
    expect(await countWaiting(w.db, w.b)).toMatchObject({ risks: 0 });
    expect(await countWaiting(w.db, w.desk)).toEqual({ risks: 1, reports: 1, businesses: 0 });
  });
  it("refuses every change from a client", async () => {
    const t = await find(w, w.a, "Alpha Commodities"),
      r = (await getTransaction(w.db, w.desk, t.id))!.reports[0];
    for (const v of [w.a, w.alpha])
      for (const job of [
        () => svc.recordRepayment(w.db, v, {}),
        () => svc.verifyReport(w.db, v, r.id),
        () => svc.publishReport(w.db, v, r.id),
        () => svc.amendReport(w.db, v, r.id, "x"),
        () => svc.endMandate(w.db, v, t.investors[0].id),
        () => svc.resolveAlert(w.db, v, t.alerts[0].id),
        () => svc.recommend(w.db, v, {}),
        () => svc.createTransaction(w.db, v, {}),
        () => svc.saveDraft(w.db, v, { transactionId: t.id }, {}),
        () => svc.raiseAlert(w.db, v, t.id, {}),
        () => svc.createOrganisation(w.db, v, {}),
        () => svc.createCommodity(w.db, v, {}),
        () => svc.changeAgreement(w.db, v, t.id, {}),
        () => svc.addInvestor(w.db, v, {}),
        () => svc.updateOrganisation(w.db, v, t.ownerId, {}),
        () => svc.removeEvidence(w.db, v, r.evidence[0].id),
        () => svc.returnToDraft(w.db, v, r.id),
      ])
        await expect(job()).rejects.toThrow("Only Prudent can do this.");
  });
  it("keeps access in force while money is owed, and only then lets Prudent end it", async () => {
    const t = await find(w, w.desk, "Meridian Minerals");
    await expect(svc.endMandate(w.db, w.desk, t.investors[0].id)).rejects.toThrow("outstanding");
    await svc.recordRepayment(w.db, w.desk, {
      mandateId: t.investors[0].id,
      amount: 50_000_000,
      paidOn: "2026-12-20",
      reference: "FINAL",
    });
    await svc.endMandate(w.db, w.desk, t.investors[0].id);
    expect(await listTransactions(w.db, w.b)).toHaveLength(0);
  });
});

describe("the eight steps", () => {
  it("runs from opening a record to a repayment", async () => {
    const w = await world(),
      orgs = await w.db.select().from(s.organisations),
      [c] = await w.db.select().from(s.commodities).where(eq(s.commodities.slug, "soybeans"));
    const org = (n: string) => orgs.find((o) => o.name === n)!.id;
    const t = await svc.createTransaction(w.db, w.desk, {
      title: "Test trade",
      ownerId: org("Horizon Trading"),
      investorId: org("Investor B"),
      contractRef: "T/1",
      principal: "40000000",
      commodityId: c.id,
      activity: "Buy and sell",
      startsOn: "2026-12-01",
      endsOn: "2027-03-01",
      expectedTonnes: "50",
      milestones: [{ title: "Stock in", dueOn: "2027-02-01" }],
    });
    const draft = {
      title: "Count",
      visitedOn: "2026-12-20",
      location: "Kaduna",
      findings: "Counted.",
      tonnesToDate: "40",
      milestoneIds: [],
    };
    const id = await svc.saveDraft(w.db, w.desk, { transactionId: t.id }, draft);
    const seen = async () => (await getTransaction(w.db, w.b, t.id))!;
    await expect(svc.publishReport(w.db, w.desk, id)).rejects.toThrow("Verify");
    await expect(svc.verifyReport(w.db, w.desk, id)).rejects.toThrow("Add at least one file");
    await svc.saveDraft(w.db, w.desk, { transactionId: t.id, reportId: id }, draft, pdf);
    await svc.verifyReport(w.db, w.desk, id);
    expect(await seen()).toMatchObject({ verifiedTonnes: null, alerts: [], reports: [] });
    await expect(svc.saveDraft(w.db, w.desk, { transactionId: t.id, reportId: id }, draft)).rejects.toThrow(
      "Only drafts",
    );
    await svc.publishReport(w.db, w.desk, id);
    expect(await seen()).toMatchObject({ verifiedTonnes: 40, alerts: [{ measuredPct: 20 }] });
    expect((await getTransaction(w.db, w.horizon, t.id))!.reports).toHaveLength(1);
    await svc.recommend(w.db, w.desk, {
      alertId: (await seen()).alerts[0].id,
      action: "Replace the late supplier",
      owner: "Horizon Trading",
    });
    for (const v of [w.b, w.horizon])
      expect((await getTransaction(w.db, v, t.id))!.allAlerts[0]).toMatchObject({
        status: "mitigating",
        recommendations: [{ action: "Replace the late supplier" }],
      });
    const mandateId = (await getTransaction(w.db, w.desk, t.id))!.investors[0].id;
    const pay = (amount: number, reference: string) =>
      svc.recordRepayment(w.db, w.desk, { mandateId, amount, reference, paidOn: "2026-12-21" });
    await pay(15_000_000, "R1");
    expect((await seen()).outstanding).toBe(25 * M);
    await expect(pay(1, "r1")).rejects.toThrow("already recorded");
    await expect(pay(25_000_001, "R2")).rejects.toThrow("more than");

    const v2 = await svc.amendReport(w.db, w.desk, id, "Second store was missed");
    await expect(svc.amendReport(w.db, w.desk, id, "again")).rejects.toThrow("already in progress");
    expect((await seen()).verifiedTonnes).toBe(40);
    await svc.saveDraft(w.db, w.desk, { transactionId: t.id, reportId: v2 }, { ...draft, tonnesToDate: "49" });
    await svc.verifyReport(w.db, w.desk, v2);
    await svc.publishReport(w.db, w.desk, v2);
    const after = await seen();
    expect(after.verifiedTonnes).toBe(49);
    expect(after.alerts).toHaveLength(0);
    expect(after.reports.map((r) => [r.version, r.status])).toEqual([
      [2, "published"],
      [1, "superseded"],
    ]);
  });
  it("refuses a file that is not what it claims to be", async () => {
    const w = await world(),
      t = await find(w, w.desk, "Alpha Commodities");
    await expect(
      svc.saveDraft(
        w.db,
        w.desk,
        { transactionId: t.id },
        { title: "x", visitedOn: "2026-12-20", location: "x", findings: "x" },
        [{ name: "photo.png", bytes: Buffer.from("<script>") }],
      ),
    ).rejects.toThrow("not a PDF");
  });
  it("closes its own alerts once a contract is repaid, and raises no new ones", async () => {
    const w = await world();
    const alpha = () => find(w, w.a, "Alpha Commodities");
    const t = await alpha();
    const pay = (amount: number, reference: string) =>
      svc.recordRepayment(w.db, w.desk, { mandateId: t.investors[0].id, amount, reference, paidOn: "2026-12-22" });
    await svc.raiseAlert(w.db, w.desk, t.id, {
      title: "Licence expires",
      detail: "At the end of the month",
      severity: "watch",
    });

    await pay(79_000_000, "PART");
    expect((await alpha()).alerts.map((a) => a.kind).sort()).toEqual(["manual", "procurement_shortfall"]);

    await pay(1_000_000, "REST");
    await w.db.update(s.milestones).set({ dueOn: "2026-12-01" }).where(eq(s.milestones.transactionId, t.id));
    await svc.assessAll(w.db);
    expect((await alpha()).alerts.map((a) => a.kind)).toEqual(["manual"]);

    const history = (await getTransaction(w.db, w.alpha, t.id))!.history.map((h) => h.summary);
    expect(history).toContain("Cleared the alert “Procurement is 20% short”: the contract is fully repaid");
    expect(history).toContain("Recorded a principal repayment of ₦1m. Nothing is outstanding now");
  });
  it("raises a price alert only past the agreed drop", async () => {
    const w = await world(),
      t = await find(w, w.desk, "Alpha Commodities");
    const add = (perTonne: number, d: string) =>
      w.db.insert(s.pricePoints).values({
        commodityId: t.commodityId,
        source: "Test",
        sourceUrl: "https://x.example",
        method: "api",
        price: perTonne,
        currency: "NGN",
        unit: "tonne",
        perTonne,
        perTonneCurrency: "NGN",
        asOf: new Date(d),
      });
    await add(1000, "2027-01-01");
    await add(910, "2027-01-05");
    await svc.assessAll(w.db);
    expect((await find(w, w.a, "Alpha Commodities")).alerts).toHaveLength(1);
    await add(800, "2027-01-09");
    await svc.assessAll(w.db);
    await svc.assessAll(w.db);
    expect((await find(w, w.a, "Alpha Commodities")).alerts.filter((a) => a.kind === "price_drop")).toMatchObject([
      { measuredPct: 20 },
    ]);
  });
});

describe("a problem that comes back", () => {
  let w: W;
  beforeAll(async () => {
    w = await world();
  });
  const alpha = () => find(w, w.a, "Alpha Commodities");
  const alerts = async (kind: string) =>
    (await getTransaction(w.db, w.alpha, (await alpha()).id))!.allAlerts.filter((a) => a.kind === kind);

  it("raises a new price alert, even for a smaller fall than last time", async () => {
    const { commodityId } = await alpha();
    const market = async (price: number, on: string) => {
      const perTonne = price * 1000;
      await w.db.insert(s.pricePoints).values({
        commodityId,
        source: "Test market",
        sourceUrl: "https://example.com",
        method: "manual",
        price,
        currency: "NGN",
        unit: "kg",
        perTonne,
        perTonneCurrency: "NGN",
        asOf: new Date(on),
      });
      await svc.assessAll(w.db);
    };
    await market(1000, "2027-01-01");
    await market(860, "2027-01-05");
    const [first] = await alerts("price_drop");
    expect(first).toMatchObject({ status: "open", measuredPct: 14 });
    await svc.recommend(w.db, w.desk, { alertId: first.id, action: "Hold the stock", owner: "Alpha Commodities" });

    await market(1000, "2027-02-10");
    expect(await alerts("price_drop")).toMatchObject([{ status: "resolved" }]);

    await market(880, "2027-02-12");
    const now = await alerts("price_drop");
    expect(now).toHaveLength(2);
    expect(now.find((a) => a.status === "open")).toMatchObject({ measuredPct: 12, recommendations: [] });
    expect(now.find((a) => a.id === first.id)).toMatchObject({
      status: "resolved",
      measuredPct: 14,
      recommendations: [{ action: "Hold the stock" }],
    });
  });
  it("raises a new alert when a milestone slips past its new date too", async () => {
    const { id } = await alpha();
    const due = async (dueOn: string) => {
      await w.db.update(s.milestones).set({ dueOn }).where(eq(s.milestones.title, "Full volume in warehouse"));
      await svc.assessAll(w.db);
    };
    await due("2026-12-01");
    expect(await alerts("milestone_overdue")).toMatchObject([{ status: "open" }]);
    await due("2027-06-01");
    expect(await alerts("milestone_overdue")).toMatchObject([{ status: "resolved" }]);
    await due("2026-12-10");
    expect((await alerts("milestone_overdue")).map((a) => a.status).sort()).toEqual(["open", "resolved"]);
    expect(
      (await getTransaction(w.db, w.alpha, id))!.alerts.filter((a) => a.kind === "milestone_overdue"),
    ).toHaveLength(1);
  });
  it("leaves an alert closed when a person closed it and nothing got worse", async () => {
    const [short] = await alerts("procurement_shortfall");
    await svc.resolveAlert(w.db, w.desk, short.id);
    await svc.assessAll(w.db);
    expect(await alerts("procurement_shortfall")).toMatchObject([{ id: short.id, status: "resolved" }]);
  });
});

describe("managing a record after it is opened", () => {
  let w: W;
  beforeAll(async () => {
    w = await world();
  });
  const terms = async () => {
    const t = (await getTransaction(w.db, w.desk, (await find(w, w.desk, "Alpha Commodities")).id))!;
    const {
      title,
      activity,
      startsOn,
      endsOn,
      expectedTonnes,
      buyPerTonne,
      sellPerTonne,
      shortfallThresholdPct,
      priceDropThresholdPct,
    } = t;
    return {
      t,
      now: {
        title,
        activity,
        startsOn,
        endsOn,
        expectedTonnes,
        buyPerTonne: buyPerTonne! / 100,
        sellPerTonne: sellPerTonne! / 100,
        shortfallThresholdPct,
        priceDropThresholdPct,
        milestones: t.milestones.map(({ id, title, dueOn }) => ({ id, title, dueOn })),
      },
    };
  };
  it("changes the agreement, says why to both parties and checks the risks again", async () => {
    const { t, now } = await terms();
    await expect(svc.changeAgreement(w.db, w.desk, t.id, now)).rejects.toThrow("Say why the agreement is changing.");
    await expect(svc.changeAgreement(w.db, w.desk, t.id, { ...now, reason: "x" })).rejects.toThrow(
      "Nothing is different",
    );
    await expect(
      svc.changeAgreement(w.db, w.desk, t.id, { ...now, reason: "x", milestones: now.milestones.slice(1) }),
    ).rejects.toThrow("part of a report");
    await svc.changeAgreement(w.db, w.desk, t.id, {
      ...now,
      shortfallThresholdPct: 25,
      milestones: [...now.milestones.slice(0, 3), { title: "Export permit issued", dueOn: "2027-02-01" }],
      reason: "Both parties signed a side letter",
    });
    for (const v of [w.a, w.alpha]) {
      const seen = (await getTransaction(w.db, v, t.id))!;
      expect(seen.alerts).toHaveLength(0);
      expect(seen.milestones.map((m) => m.title)).toEqual([
        "Buying agents funded",
        "Full volume in warehouse",
        "Quality certificate issued",
        "Export permit issued",
      ]);
      expect(seen.milestones[0].done).toBe(true);
      expect(seen.history.find((h) => h.action === "agreement.changed")!.summary).toMatch(
        /volume limit from 10% to 25%.*Reason: Both parties signed/,
      );
    }
  });
  it("clears the alert of a milestone that was removed", async () => {
    const { t, now } = await terms(),
      step = { title: "Missed step", dueOn: "2026-11-01" };
    await svc.changeAgreement(w.db, w.desk, t.id, { ...now, milestones: [...now.milestones, step], reason: "Add" });
    expect((await find(w, w.a, "Alpha Commodities")).alerts.map((a) => a.kind)).toEqual(["milestone_overdue"]);
    await svc.changeAgreement(w.db, w.desk, t.id, { ...now, reason: "Remove" });
    expect((await find(w, w.a, "Alpha Commodities")).alerts).toEqual([]);
  });
  it("adds a second investor who sees only their own contract", async () => {
    const { t } = await terms(),
      orgs = await w.db.select().from(s.organisations),
      org = (n: string) => orgs.find((o) => o.name === n)!.id;
    const input = {
      transactionId: t.id,
      investorId: org("Investor B"),
      contractRef: "INV-B/ALPHA/01",
      principal: "30,000,000",
      effectiveFrom: "2026-12-20",
    };
    await expect(svc.addInvestor(w.db, w.desk, { ...input, investorId: org("Horizon Trading") })).rejects.toThrow(
      "from the list",
    );
    await expect(svc.addInvestor(w.db, w.desk, { ...input, investorId: org("Investor A") })).rejects.toThrow(
      "already finances",
    );
    await expect(svc.addInvestor(w.db, w.desk, { ...input, effectiveFrom: "2028-01-01" })).rejects.toThrow(
      "before that start date",
    );
    await svc.addInvestor(w.db, w.desk, input);
    const b = (await getTransaction(w.db, w.b, t.id))!,
      a = (await getTransaction(w.db, w.a, t.id))!,
      owner = (await getTransaction(w.db, w.alpha, t.id))!;
    expect([b.principal, a.principal, owner.principal]).toEqual([30 * M, 100 * M, 130 * M]);
    expect(b.investors.map((i) => i.name)).toEqual(["Investor B"]);
    expect(b.repayments).toHaveLength(0);
    expect(owner.investors).toHaveLength(2);
    expect(JSON.stringify(a.history)).not.toContain("Investor B");
    expect(JSON.stringify(b.history)).not.toContain("₦100m");
    expect(JSON.stringify(await listActivity(w.db, w.a))).not.toContain("Investor B");
  });
  /** A risk that everyone on the transaction can see. */
  const leak = async () => {
    const { t } = await terms();
    await svc.raiseAlert(w.db, w.desk, t.id, {
      title: "The store roof leaks",
      detail: "Rain reached the sacks by the door.",
      severity: "watch",
    });
    const alert = (await getTransaction(w.db, w.desk, t.id))!.alerts.find((a) => a.kind === "manual")!;
    return { t, alert };
  };
  it("keeps advice for one investor away from the other", async () => {
    const { t, alert } = await leak();
    const ask = (owner: string, action: string, alertId = alert.id) =>
      svc.recommend(w.db, w.desk, { alertId, owner, action });
    await ask("Investor B", "Hold the second payment.");
    await ask("Alpha Commodities", "Buy the missing sesame.");
    await ask("Prudent", "Count again in January.");
    const everything = async (v: W["a"]) =>
      JSON.stringify([
        await getTransaction(w.db, v, t.id),
        await listTransactions(w.db, v),
        await listRisks(w.db, v),
        await listActivity(w.db, v),
      ]);
    for (const v of [w.desk, w.alpha, w.b]) expect(await everything(v)).toContain("Hold the second payment.");
    const a = await everything(w.a);
    expect(a).not.toMatch(/Hold the second payment|Investor B/);
    expect(a).toContain("Buy the missing sesame.");
    expect(a).toContain("Count again in January.");
  });
  it("asks only people who can see the risk", async () => {
    const { t, alert } = await leak();
    const ask = (owner: string, alertId = alert.id) =>
      svc.recommend(w.db, w.desk, { alertId, owner, action: "Call the buyer." });
    for (const stranger of ["Horizon Trading", "Investor Z"])
      await expect(ask(stranger)).rejects.toThrow("Choose who acts from the list");
    const yesterday = new Date(Date.parse(today()) - 86_400_000).toISOString().slice(0, 10);
    await w.db.update(s.transactions).set({ endsOn: yesterday }).where(eq(s.transactions.id, t.id));
    await svc.assessAll(w.db);
    const late = (await getTransaction(w.db, w.a, t.id))!.alerts.find((x) => x.kind === "repayment_overdue")!;
    await expect(ask("Investor B", late.id)).rejects.toThrow("Choose who acts from the list");
    await ask("Investor A", late.id);
    await ask("Alpha Commodities", late.id);
    expect(JSON.stringify(await listRisks(w.db, w.b))).not.toContain("Call the buyer.");
  });
  it("adds a commodity once", async () => {
    await svc.createCommodity(w.db, w.desk, { name: "Cocoa beans", benchmark: "Ondo farm gate price" });
    await expect(svc.createCommodity(w.db, w.desk, { name: "cocoa  Beans", benchmark: "x" })).rejects.toThrow(
      "already in the list",
    );
    expect((await listMarkets(w.db, w.desk)).find((m) => m.commodity.slug === "cocoa-beans")).toMatchObject({
      latest: null,
      stale: false,
    });
  });
});

describe("money that is not back when the agreement ends", () => {
  let w: W, id: string;
  const from = (days: number) => new Date(Date.parse(today()) + days * 86_400_000).toISOString().slice(0, 10);
  const ends = async (days: number) => {
    await w.db
      .update(s.transactions)
      .set({ endsOn: from(days) })
      .where(eq(s.transactions.id, id));
    await svc.assessAll(w.db);
  };
  const late = async (v: W["a"], open = true) =>
    (await getTransaction(w.db, v, id))!.allAlerts
      .filter((a) => a.kind === "repayment_overdue" && (a.status !== "resolved") === open)
      .map((a) => `${a.title}, ${a.severity}`)
      .sort();
  beforeAll(async () => {
    w = await world();
    id = (await find(w, w.desk, "Alpha Commodities")).id;
    await svc.addInvestor(w.db, w.desk, {
      transactionId: id,
      investorId: w.b.orgId,
      contractRef: "INV-B/ALPHA/01",
      principal: "5,000,000",
      effectiveFrom: "2026-10-06",
    });
  });
  it("is not late on the last day, only after it", async () => {
    await ends(0);
    expect(await late(w.desk)).toEqual([]);
    await ends(-1);
    expect(await late(w.desk)).toEqual(["₦5m is overdue, high", "₦80m is overdue, high"]);
  });
  it("tells each investor about their own contract only", async () => {
    expect(await late(w.alpha)).toEqual(["₦5m is overdue, high", "₦80m is overdue, high"]);
    for (const [v, own, other] of [
      [w.a, "₦80m", "₦5m"],
      [w.b, "₦5m", "₦80m"],
    ] as const) {
      expect(await late(v)).toEqual([`${own} is overdue, high`]);
      const everything = JSON.stringify([
        await getTransaction(w.db, v, id),
        await listTransactions(w.db, v),
        await listRisks(w.db, v),
        await listActivity(w.db, v),
      ]);
      expect(everything).toContain(`Raised an alert automatically: ${own} is overdue`);
      expect(everything).not.toContain(`${other} is overdue`);
    }
    // The shortfall that everyone sees, and their own late money.
    expect((await countWaiting(w.db, w.b)).risks).toBe(2);
    expect((await countWaiting(w.db, w.desk)).risks).toBe(3);
  });
  it("clears one contract when it is repaid, and keeps the other", async () => {
    const mandateId = (await getTransaction(w.db, w.b, id))!.investors[0].id;
    await svc.recordRepayment(w.db, w.desk, { mandateId, amount: "2000000", reference: "B-1", paidOn: from(0) });
    expect(await late(w.b)).toEqual(["₦3m is overdue, high"]);
    await svc.recordRepayment(w.db, w.desk, { mandateId, amount: "3000000", reference: "B-2", paidOn: from(0) });
    expect([await late(w.b), await late(w.b, false)]).toEqual([[], ["₦3m is overdue, high"]]);
    expect(await late(w.desk)).toEqual(["₦80m is overdue, high"]);
    expect((await listActivity(w.db, w.b)).map((h) => h.summary)).toContain(
      "Cleared the alert “₦3m is overdue”: the contract is fully repaid",
    );
    expect(JSON.stringify(await listActivity(w.db, w.a))).not.toContain("₦3m is overdue");
  });
  it("comes back as critical after 30 days, even if someone closed it", async () => {
    const [a] = (await getTransaction(w.db, w.a, id))!.alerts.filter((x) => x.kind === "repayment_overdue");
    await svc.resolveAlert(w.db, w.desk, a.id);
    await svc.assessAll(w.db);
    expect(await late(w.a)).toEqual([]);
    await ends(-31);
    expect(await late(w.a)).toEqual(["₦80m is overdue, critical"]);
  });
  it("clears when both parties agree a later end", async () => {
    await ends(20);
    expect(await late(w.a)).toEqual([]);
    expect((await listActivity(w.db, w.a)).map((h) => h.summary)).toContainEqual(
      expect.stringContaining("Cleared the alert “₦80m is overdue”: the agreement now ends on"),
    );
  });
  it("looks for risks as soon as a transaction is opened", async () => {
    const [sesame] = await w.db.select().from(s.commodities).where(eq(s.commodities.slug, "sesame"));
    const t = await svc.createTransaction(w.db, w.desk, {
      ownerId: w.horizon.orgId,
      investorId: w.a.orgId,
      commodityId: sesame.id,
      contractRef: "OLD",
      principal: "50000",
      title: "An old agreement",
      activity: "Buy and sell sesame.",
      expectedTonnes: "4",
      startsOn: from(-60),
      endsOn: from(-1),
      milestones: [{ title: "Goods sold", dueOn: from(-10) }],
    });
    expect((await getTransaction(w.db, w.a, t.id))!.alerts.map((a) => a.title).sort()).toEqual([
      "“Goods sold” is overdue",
      "₦50,000 is overdue",
    ]);
  });
});
