import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as s from "@/db/schema";
import * as joining from "@/server/joining";
import * as people from "@/server/people";
import { samplePdf } from "@/server/seed";
import * as svc from "@/server/services";
import { tellAnswer, tellNewBusiness, tellOpened, tellRisks } from "@/server/tell";
import { world } from "./helpers";

type Sent = { to: string; subject: string; url?: string; text: string };
let w: Awaited<ReturnType<typeof world>>, file: string;
beforeEach(async () => {
  file = join(mkdtempSync(join(tmpdir(), "tell-")), "outbox.jsonl");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("EMAIL_OUTBOX", file);
  vi.stubEnv("BETTER_AUTH_URL", "https://app.example");
  w = await world();
});
afterEach(() => vi.unstubAllEnvs());

let read = 0;
beforeEach(() => {
  read = 0;
});
/** The emails sent since the last look, as "address: subject". */
const news = (): Sent[] => {
  let all: Sent[] = [];
  try {
    all = readFileSync(file, "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
  } catch {}
  return all.slice(read, (read = all.length));
};
const lines = (l: Sent[]) => l.map((m) => `${m.to}: ${m.subject}`).sort();
const idOf = async (owner: string) =>
  (
    await w.db
      .select({ id: s.transactions.id })
      .from(s.transactions)
      .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
      .where(eq(s.organisations.name, owner))
  )[0].id;
const publish = async (transactionId: string, tonnesToDate: string, visitedOn = "2026-12-22") => {
  const id = await svc.saveDraft(
    w.db,
    w.desk,
    { transactionId },
    { title: "Count", visitedOn, location: "Kano", findings: "Counted.", tonnesToDate, milestoneIds: [] },
    [{ name: "count.pdf", bytes: samplePdf(["test"]) }],
  );
  await svc.verifyReport(w.db, w.desk, id);
  await svc.publishReport(w.db, w.desk, id);
};
const signUp = async (confirmed: boolean) => {
  const password = "copper lantern river",
    { id } = await joining.signUp(w.db, "1.1.1.1", {
      name: "Bola Ade",
      email: "bola@farm.example",
      password,
      again: password,
    });
  if (confirmed) await people.confirmEmail(w.db, (await people.verification(w.db, id))!.token);
  await joining.chooseSide(w.db, id, { side: "investee" });
  await joining.saveBusiness(w.db, id, { business: "Bola Farms", sector: "Sesame", location: "Kano" });
  return (await w.db.select().from(s.user).where(eq(s.user.id, id)))[0];
};
const called = { note: "Called the number in the register" };

describe("a new business", () => {
  it("reaches Prudent's admins with a link to the check, and nobody else", async () => {
    const u = await signUp(true);
    await people.accept(
      w.db,
      await people.invite(w.db, w.desk, { name: "Not An Admin", email: "staff@prudent.example", orgId: "prudent" }),
      { password: "window basket orange", again: "window basket orange" },
    );
    await tellNewBusiness(w.db, u.id);
    const [mail, ...rest] = news();
    expect(rest).toEqual([]);
    expect(mail).toMatchObject({
      to: "desk@prudent.example",
      subject: "Bola Farms is waiting for your check",
      url: `https://app.example/businesses/${u.orgId}`,
    });
    expect(mail.text).toContain("bola@farm.example");
  });
  it("hears what Prudent decided", async () => {
    const u = await signUp(true);
    await tellAnswer(await joining.confirmBusiness(w.db, w.desk, u.orgId!, called));
    const [mail] = news();
    expect(mail).toMatchObject({ to: "bola@farm.example", subject: "Bola Farms is confirmed" });
    // How it was checked is for Prudent only.
    expect(mail.text).not.toContain("register");
  });
  it("hears when it is declined, but nothing goes to an address nobody confirmed", async () => {
    const u = await signUp(true);
    await tellAnswer(await joining.declineBusiness(w.db, w.desk, u.orgId!, called));
    expect(lines(news())).toEqual(["bola@farm.example: We could not confirm Bola Farms"]);
    await w.db.update(s.user).set({ email: "old@farm.example" }).where(eq(s.user.id, u.id));
    const other = await signUp(false);
    await tellAnswer(await joining.declineBusiness(w.db, w.desk, other.orgId!, called));
    expect(news()).toEqual([]);
  });
});

describe("risks", () => {
  beforeEach(async () => {
    await tellRisks(w.db);
    news();
  });

  it("tells the business and its investor once, and nobody else", async () => {
    await publish(await idOf("Meridian Minerals"), "1");
    await tellRisks(w.db);
    const sent = news();
    expect(sent.map((m) => m.to).sort()).toEqual(["office@meridian.example", "team@investor-b.example"]);
    expect(sent[0].subject).toMatch(/^Critical risk: Procurement is .*% short, Meridian Minerals$/);
    expect(sent[0].url).toBe(`https://app.example/transactions/${await idOf("Meridian Minerals")}?tab=risks`);
    await tellRisks(w.db);
    expect(news()).toEqual([]);
  });
  it("two people working at once cannot send it twice", async () => {
    await publish(await idOf("Meridian Minerals"), "1");
    await Promise.all([tellRisks(w.db), tellRisks(w.db)]);
    expect(news()).toHaveLength(2);
  });
  it("sends advice to both parties", async () => {
    const [alert] = await w.db.select().from(s.alerts);
    await svc.recommend(w.db, w.desk, {
      alertId: alert.id,
      action: "Buy the missing sesame.",
      owner: "Alpha Commodities",
      dueOn: "2026-12-30",
    });
    await tellRisks(w.db);
    const sent = news();
    expect(lines(sent)).toEqual([
      "office@alpha.example: What Prudent recommends: Alpha Commodities, PM-0001",
      "team@investor-a.example: What Prudent recommends: Alpha Commodities, PM-0001",
    ]);
    expect(sent[0].text).toContain("Buy the missing sesame.");
  });
  it("sends advice for one investor to that investor and the business, not to the other investor", async () => {
    const id = await idOf("Alpha Commodities"),
      [alert] = await w.db.select().from(s.alerts);
    await svc.addInvestor(w.db, w.desk, {
      transactionId: id,
      investorId: w.b.orgId,
      contractRef: "INV-B/ALPHA/01",
      principal: "5,000,000",
      effectiveFrom: "2026-10-06",
    });
    await svc.recommend(w.db, w.desk, { alertId: alert.id, action: "Hold the payment.", owner: "Investor B" });
    await tellRisks(w.db);
    expect(lines(news())).toEqual([
      "office@alpha.example: What Prudent recommends: Alpha Commodities, PM-0001",
      "team@investor-b.example: What Prudent recommends: Alpha Commodities, PM-0001",
    ]);
  });
  it("puts advice given straight away in the same email", async () => {
    const id = await idOf("Horizon Trading");
    await svc.raiseAlert(w.db, w.desk, id, {
      title: "Road closed",
      detail: "The road to the warehouse is flooded.",
      severity: "high",
    });
    const [alert] = await w.db.select().from(s.alerts).where(eq(s.alerts.transactionId, id));
    await svc.recommend(w.db, w.desk, {
      alertId: alert.id,
      action: "Use the northern road.",
      owner: "Horizon Trading",
    });
    await tellRisks(w.db);
    const sent = news();
    expect(lines(sent)).toEqual([
      "office@horizon.example: High risk: Road closed, Horizon Trading",
      "team@investor-a.example: High risk: Road closed, Horizon Trading",
    ]);
    expect(sent[0].text).toContain("Use the northern road.");
  });
  it("says it again only when it gets more serious", async () => {
    const id = await idOf("Alpha Commodities");
    await publish(id, "79");
    await tellRisks(w.db);
    expect(news()).toEqual([]);
    await publish(id, "79.5", "2026-12-23");
    await tellRisks(w.db);
    expect(news()).toEqual([]);
    await svc
      .amendReport(
        w.db,
        w.desk,
        (await w.db.select().from(s.reports).where(eq(s.reports.tonnesToDate, 79.5)))[0].id,
        "Counted again",
      )
      .then(async (v2) => {
        await svc.saveDraft(
          w.db,
          w.desk,
          { transactionId: id, reportId: v2 },
          {
            title: "Count",
            visitedOn: "2026-12-23",
            location: "Kano",
            findings: "Counted again.",
            tonnesToDate: "60",
            milestoneIds: [],
          },
        );
        await svc.verifyReport(w.db, w.desk, v2);
        await svc.publishReport(w.db, w.desk, v2);
      });
    await tellRisks(w.db);
    expect(lines(news())).toEqual([
      "office@alpha.example: Critical risk: Procurement is 40% short, Alpha Commodities",
      "team@investor-a.example: Critical risk: Procurement is 40% short, Alpha Commodities",
    ]);
  });
  it("tells an investor about their own late money, never another investor's", async () => {
    const id = await idOf("Alpha Commodities");
    await svc.addInvestor(w.db, w.desk, {
      transactionId: id,
      investorId: w.b.orgId,
      contractRef: "INV-B/ALPHA/01",
      principal: "5,000,000",
      effectiveFrom: "2026-10-06",
    });
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await w.db.update(s.transactions).set({ endsOn: yesterday }).where(eq(s.transactions.id, id));
    await w.db.update(s.alerts).set({ toldAt: new Date() });
    await svc.assessAll(w.db);
    await tellRisks(w.db);
    expect(lines(news().filter((m) => m.subject.includes("₦")))).toEqual([
      "office@alpha.example: High risk: ₦5m is overdue, Alpha Commodities",
      "office@alpha.example: High risk: ₦80m is overdue, Alpha Commodities",
      "team@investor-a.example: High risk: ₦80m is overdue, Alpha Commodities",
      "team@investor-b.example: High risk: ₦5m is overdue, Alpha Commodities",
    ]);
  });
  it("skips people whose account is off or whose address is not confirmed", async () => {
    await w.db.update(s.user).set({ disabledAt: new Date() }).where(eq(s.user.email, "team@investor-b.example"));
    await w.db.update(s.user).set({ emailVerified: false }).where(eq(s.user.email, "office@meridian.example"));
    await publish(await idOf("Meridian Minerals"), "1");
    await tellRisks(w.db);
    expect(news()).toEqual([]);
  });
});

describe("a transaction that opens", () => {
  it("tells each investor about its own share only", async () => {
    const id = await idOf("Meridian Minerals");
    await svc.addInvestor(w.db, w.desk, {
      transactionId: id,
      investorId: w.a.orgId,
      contractRef: "C-2",
      principal: "25,000,000",
      effectiveFrom: "2026-12-20",
    });
    await tellOpened(w.db, id, w.a.orgId!);
    const sent = news();
    expect(lines(sent)).toEqual(["team@investor-a.example: You can now follow Meridian Minerals"]);
    expect(sent[0].text).toMatch(/You financed\s+₦25,000,000/);
    expect(sent[0].text).not.toMatch(/60,000,000|85,000,000|Investor B/);
    await tellOpened(w.db, id);
    expect(
      news()
        .map((m) => m.to)
        .sort(),
    ).toEqual(["office@meridian.example", "team@investor-a.example", "team@investor-b.example"]);
  });
});
