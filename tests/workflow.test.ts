import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { getEvidenceFile, getTransaction, listMarkets, listTransactions } from "@/server/read";
import { samplePdf } from "@/server/seed";
import * as svc from "@/server/services";
import { world } from "./helpers";

type W = Awaited<ReturnType<typeof world>>;
const M = 100 * 1_000_000;
const pdf = [{ name: "count.pdf", bytes: samplePdf(["test"]) }];
const find = async (w: W, who: W["a"], owner: string) => (await listTransactions(w.db, who)).find((t) => t.owner.name === owner)!;

describe("sample data from the brief", () => {
  let w: W; beforeAll(async () => { w = await world(); });
  const exposure = async (v: W["a"]) => (await listTransactions(w.db, v)).reduce((n, t) => n + t.outstanding, 0);
  it("gives Investor A ₦130m and Investor B ₦50m outstanding", async () => { expect(await exposure(w.a)).toBe(130 * M); expect(await exposure(w.b)).toBe(50 * M); });
  it("raised Alpha's 20% shortfall by itself, and nothing else", async () => {
    expect((await find(w, w.a, "Alpha Commodities")).alerts).toMatchObject([{ kind: "procurement_shortfall", measuredPct: 20, thresholdPct: 10, status: "open" }]);
    expect((await listTransactions(w.db, w.desk)).flatMap((t) => t.alerts)).toHaveLength(1);
  });
});

describe("who can see what", () => {
  let w: W; beforeAll(async () => { w = await world(); });
  it("limits lists to each party", async () => {
    const names = async (v: W["a"]) => (await listTransactions(w.db, v)).map((t) => t.owner.name).sort();
    expect(await names(w.a)).toEqual(["Alpha Commodities", "Horizon Trading"]); expect(await names(w.b)).toEqual(["Meridian Minerals"]); expect(await names(w.alpha)).toEqual(["Alpha Commodities"]);
  });
  it("refuses a direct link to someone else's record, file or price", async () => {
    const alpha = await find(w, w.a, "Alpha Commodities");
    expect(await getTransaction(w.db, w.b, alpha.id)).toBeNull(); expect(await getTransaction(w.db, w.horizon, alpha.id)).toBeNull(); expect(await getTransaction(w.db, w.b, "nonsense")).toBeNull();
    const file = (await getTransaction(w.db, w.a, alpha.id))!.reports[0].evidence[0].id;
    expect(await getEvidenceFile(w.db, w.a, file)).not.toBeNull(); expect(await getEvidenceFile(w.db, w.b, file)).toBeNull();
    expect((await listMarkets(w.db, w.b)).map((m) => m.commodity.slug)).toEqual(["lithium"]);
  });
  it("hides drafts, their files and internal history from clients", async () => {
    const id = (await find(w, w.a, "Horizon Trading")).id, staff = (await getTransaction(w.db, w.desk, id))!;
    for (const v of [w.a, w.horizon]) { const t = (await getTransaction(w.db, v, id))!; expect(t.reports).toHaveLength(0); expect(t.verifiedTonnes).toBeNull(); expect(t.history.some((h) => h.internal)).toBe(false); expect(await getEvidenceFile(w.db, v, staff.reports[0].evidence[0].id)).toBeNull(); }
  });
  it("refuses every change from a client", async () => {
    const t = await find(w, w.a, "Alpha Commodities"), r = (await getTransaction(w.db, w.desk, t.id))!.reports[0];
    for (const v of [w.a, w.alpha]) for (const job of [() => svc.recordRepayment(w.db, v, {}), () => svc.verifyReport(w.db, v, r.id), () => svc.publishReport(w.db, v, r.id), () => svc.amendReport(w.db, v, r.id, "x"), () => svc.endMandate(w.db, v, t.investors[0].id), () => svc.resolveAlert(w.db, v, t.alerts[0].id), () => svc.recommend(w.db, v, {}), () => svc.createTransaction(w.db, v, {}), () => svc.saveDraft(w.db, v, { transactionId: t.id }, {}), () => svc.raiseAlert(w.db, v, t.id, {}), () => svc.createOrganisation(w.db, v, {}), () => svc.updateOrganisation(w.db, v, t.ownerId, {}), () => svc.removeEvidence(w.db, v, r.evidence[0].id), () => svc.returnToDraft(w.db, v, r.id)])
      await expect(job()).rejects.toThrow("Only Prudent can do this.");
  });
  it("keeps access in force while money is owed, and only then lets Prudent end it", async () => {
    const t = await find(w, w.desk, "Meridian Minerals");
    await expect(svc.endMandate(w.db, w.desk, t.investors[0].id)).rejects.toThrow("outstanding");
    await svc.recordRepayment(w.db, w.desk, { mandateId: t.investors[0].id, amount: 50_000_000, paidOn: "2026-12-20", reference: "FINAL" });
    await svc.endMandate(w.db, w.desk, t.investors[0].id);
    expect(await listTransactions(w.db, w.b)).toHaveLength(0);
  });
});

describe("the eight steps", () => {
  it("runs from opening a record to a repayment", async () => {
    const w = await world(), orgs = await w.db.select().from(s.organisations), [c] = await w.db.select().from(s.commodities).where(eq(s.commodities.slug, "soybeans"));
    const org = (n: string) => orgs.find((o) => o.name === n)!.id;
    const t = await svc.createTransaction(w.db, w.desk, { title: "Test trade", ownerId: org("Horizon Trading"), investorId: org("Investor B"), contractRef: "T/1", principal: "40000000", commodityId: c.id, activity: "Buy and sell", startsOn: "2026-12-01", endsOn: "2027-03-01", expectedTonnes: "50", milestones: [{ title: "Stock in", dueOn: "2027-02-01" }] });
    const draft = { title: "Count", visitedOn: "2026-12-20", location: "Kaduna", findings: "Counted.", tonnesToDate: "40", milestoneIds: [] };
    const id = await svc.saveDraft(w.db, w.desk, { transactionId: t.id }, draft);
    const seen = async () => (await getTransaction(w.db, w.b, t.id))!;
    await expect(svc.publishReport(w.db, w.desk, id)).rejects.toThrow("Verify"); await expect(svc.verifyReport(w.db, w.desk, id)).rejects.toThrow("evidence");
    await svc.saveDraft(w.db, w.desk, { transactionId: t.id, reportId: id }, draft, pdf);
    await svc.verifyReport(w.db, w.desk, id);
    expect(await seen()).toMatchObject({ verifiedTonnes: null, alerts: [], reports: [] });
    await expect(svc.saveDraft(w.db, w.desk, { transactionId: t.id, reportId: id }, draft)).rejects.toThrow("Only drafts");
    await svc.publishReport(w.db, w.desk, id);
    expect(await seen()).toMatchObject({ verifiedTonnes: 40, alerts: [{ measuredPct: 20 }] }); expect((await getTransaction(w.db, w.horizon, t.id))!.reports).toHaveLength(1);
    await svc.recommend(w.db, w.desk, { alertId: (await seen()).alerts[0].id, action: "Replace the late supplier", owner: "Horizon Trading" });
    for (const v of [w.b, w.horizon]) expect((await getTransaction(w.db, v, t.id))!.allAlerts[0]).toMatchObject({ status: "mitigating", recommendations: [{ action: "Replace the late supplier" }] });
    const mandateId = (await getTransaction(w.db, w.desk, t.id))!.investors[0].id;
    const pay = (amount: number, reference: string) => svc.recordRepayment(w.db, w.desk, { mandateId, amount, reference, paidOn: "2026-12-21" });
    await pay(15_000_000, "R1"); expect((await seen()).outstanding).toBe(25 * M);
    await expect(pay(1, "r1")).rejects.toThrow("already recorded"); await expect(pay(25_000_001, "R2")).rejects.toThrow("more than");

    const v2 = await svc.amendReport(w.db, w.desk, id, "Second store was missed");
    await expect(svc.amendReport(w.db, w.desk, id, "again")).rejects.toThrow("already in progress"); expect((await seen()).verifiedTonnes).toBe(40);
    await svc.saveDraft(w.db, w.desk, { transactionId: t.id, reportId: v2 }, { ...draft, tonnesToDate: "49" }); await svc.verifyReport(w.db, w.desk, v2); await svc.publishReport(w.db, w.desk, v2);
    const after = await seen(); expect(after.verifiedTonnes).toBe(49); expect(after.alerts).toHaveLength(0); expect(after.reports.map((r) => [r.version, r.status])).toEqual([[2, "published"], [1, "superseded"]]);
  });
  it("refuses a file that is not what it claims to be", async () => {
    const w = await world(), t = await find(w, w.desk, "Alpha Commodities");
    await expect(svc.saveDraft(w.db, w.desk, { transactionId: t.id }, { title: "x", visitedOn: "2026-12-20", location: "x", findings: "x" }, [{ name: "photo.png", bytes: Buffer.from("<script>") }])).rejects.toThrow("not a PDF");
  });
  it("raises a price alert only past the agreed drop", async () => {
    const w = await world(), t = await find(w, w.desk, "Alpha Commodities");
    const add = (perTonne: number, d: string) => w.db.insert(s.pricePoints).values({ commodityId: t.commodityId, source: "Test", sourceUrl: "https://x.example", method: "api", price: perTonne, currency: "NGN", unit: "tonne", perTonne, perTonneCurrency: "NGN", asOf: new Date(d) });
    await add(1000, "2027-01-01"); await add(910, "2027-01-05"); await svc.assessAll(w.db); expect((await find(w, w.a, "Alpha Commodities")).alerts).toHaveLength(1);
    await add(800, "2027-01-09"); await svc.assessAll(w.db); await svc.assessAll(w.db); expect((await find(w, w.a, "Alpha Commodities")).alerts.filter((a) => a.kind === "price_drop")).toMatchObject([{ measuredPct: 20 }]);
  });
});
