import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import type { Viewer } from "./access";
import { demoAccounts } from "./demo";
import * as svc from "./services";

/** A small, valid PDF that says plainly what it is. */
export function samplePdf(lines: string[]) {
  const body = [
    "BT /F1 13 Tf 56 770 Td 20 TL",
    ...lines.map((l) => `(${l.replace(/[()\\]/g, "\\$&")}) Tj T*`),
    "ET",
  ].join("\n");
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${body.length}>>\nstream\n${body}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let out = "%PDF-1.4\n";
  const at: number[] = [];
  objs.forEach((o, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

/**
 * Loads the brief's fictional transactions through the same services the app uses,
 * so exposure and the shortfall alert are worked out, not written in.
 */
export async function seed(db: Db, passwordHash: string) {
  const [exists] = await db.select({ id: s.user.id }).from(s.user).limit(1);
  if (exists) return false;
  await db.insert(s.commodities).values([
    { slug: "sesame", name: "Sesame", benchmark: "Nigerian exchange spot price", staleAfterDays: 7 },
    { slug: "soybeans", name: "Soybeans", benchmark: "Chicago soybean futures", staleAfterDays: 5 },
    {
      slug: "lithium",
      name: "Lithium",
      benchmark: "Refined lithium carbonate, Guangzhou",
      comparable: false,
      staleAfterDays: 5,
    },
  ]);
  const profiles = [
    { kind: "investor", name: "Investor A", location: "Lagos" },
    { kind: "investor", name: "Investor B", location: "Abuja" },
    { kind: "investee", name: "Alpha Commodities", sector: "Agriculture", location: "Kano" },
    { kind: "investee", name: "Horizon Trading", sector: "Commodities trading", location: "Kaduna" },
    { kind: "investee", name: "Meridian Minerals", sector: "Mining", location: "Nasarawa" },
  ] as const;
  const orgs = await db
    .insert(s.organisations)
    .values(profiles.map((p) => ({ ...p, checkedAt: new Date() })))
    .returning();
  const org = (n: string) => orgs.find((o) => o.name === n)!.id;
  for (const a of demoAccounts) {
    const id = randomUUID();
    await db.insert(s.user).values({
      id,
      name: a.name,
      email: a.email,
      emailVerified: true,
      role: a.role,
      orgId: a.org ? org(a.org) : null,
      isAdmin: a.role === "prudent",
      onboardedAt: new Date(),
    });
    await db
      .insert(s.account)
      .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: passwordHash });
  }
  const [desk] = await db.select().from(s.user).where(eq(s.user.email, "desk@prudent.example"));
  const v: Viewer = { userId: desk.id, name: desk.name, role: "prudent", orgId: null };
  const commodity = Object.fromEntries((await db.select().from(s.commodities)).map((c) => [c.slug, c.id]));
  const mandateOf = async (tx: string) =>
    (await db.select().from(s.mandates).where(eq(s.mandates.transactionId, tx)))[0].id;
  const steps = async (tx: string, n: number) =>
    (await db.select().from(s.milestones).where(eq(s.milestones.transactionId, tx)).orderBy(s.milestones.dueOn))
      .slice(0, n)
      .map((m) => m.id);
  const pdf = (name: string, ...lines: string[]) => ({
    name,
    bytes: samplePdf(["Prudent Monitoring: fictional sample document", "", ...lines]),
  });

  // Risks are checked when each report is published, not before it exists.
  const open = (terms: object) => svc.createTransaction(db, v, terms, false);

  const alpha = await open({
    title: "Sesame for export, Kano",
    ownerId: org("Alpha Commodities"),
    investorId: org("Investor A"),
    contractRef: "INV-A/ALPHA/01",
    principal: 100_000_000,
    commodityId: commodity.sesame,
    activity:
      "Buy cleaned sesame from licensed agents around Kano, store it in a bonded warehouse and sell to an export buyer.",
    startsOn: "2026-10-05",
    endsOn: "2027-02-26",
    expectedTonnes: 100,
    buyPerTonne: 1_000_000,
    sellPerTonne: 1_350_000,
    shortfallThresholdPct: 10,
    milestones: [
      { title: "Buying agents funded", dueOn: "2026-10-16" },
      { title: "Full volume in warehouse", dueOn: "2026-12-31" },
      { title: "Quality certificate issued", dueOn: "2027-01-15" },
      { title: "Goods sold and principal repaid", dueOn: "2027-02-26" },
    ],
  });
  const a1 = await svc.saveDraft(
    db,
    v,
    { transactionId: alpha.id },
    {
      title: "Warehouse count, Kano",
      visitedOn: "2026-12-14",
      location: "Bonded warehouse, Kano",
      findings:
        "We counted 1,600 bags of 50 kg, which is 80 tonnes. Records show 100 tonnes should be in store. The agents say deliveries from two suppliers are late. The stock we saw was dry, clean and stacked off the floor.",
      tonnesToDate: 80,
      tonnesDueByVisit: 100,
      milestoneIds: await steps(alpha.id, 1),
    },
    [
      pdf(
        "warehouse-count-kano.pdf",
        "Bags counted: 1,600 at 50 kg each",
        "Total in store: 80 tonnes",
        "Agreed volume: 100 tonnes",
      ),
    ],
  );
  await svc.verifyReport(db, v, a1);
  await svc.publishReport(db, v, a1);
  await svc.recordRepayment(db, v, {
    mandateId: await mandateOf(alpha.id),
    amount: 20_000_000,
    paidOn: "2026-12-04",
    reference: "ALPHA-REP-01",
  });

  const horizon = await open({
    title: "Soybeans for local crushers",
    ownerId: org("Horizon Trading"),
    investorId: org("Investor A"),
    contractRef: "INV-A/HORIZON/01",
    principal: 50_000_000,
    commodityId: commodity.soybeans,
    activity: "Buy soybeans at harvest in Kaduna and supply two oil mills on fixed-price contracts.",
    startsOn: "2026-12-01",
    endsOn: "2027-04-30",
    expectedTonnes: 75,
    buyPerTonne: 620_000,
    sellPerTonne: 760_000,
    milestones: [
      { title: "Suppliers contracted", dueOn: "2027-01-08" },
      { title: "Full volume in warehouse", dueOn: "2027-02-12" },
      { title: "Delivered to mills and principal repaid", dueOn: "2027-04-30" },
    ],
  });
  await svc.saveDraft(
    db,
    v,
    { transactionId: horizon.id },
    {
      title: "First supplier visit, Kaduna",
      visitedOn: "2026-12-16",
      location: "Aggregation centre, Kaduna",
      findings:
        "Three of four suppliers have signed. 30 tonnes are already in store, in line with the plan for this visit.",
      tonnesToDate: 30,
      tonnesDueByVisit: 30,
      milestoneIds: [],
    },
    [pdf("supplier-visit-kaduna.pdf", "Suppliers signed: 3 of 4", "In store: 30 tonnes")],
  );

  const meridian = await open({
    title: "Lithium ore from Nasarawa",
    ownerId: org("Meridian Minerals"),
    investorId: org("Investor B"),
    contractRef: "INV-B/MERIDIAN/01",
    principal: 60_000_000,
    commodityId: commodity.lithium,
    activity: "Buy lithium-bearing ore from licensed sites in Nasarawa, grade it and sell to a processor.",
    startsOn: "2026-09-14",
    endsOn: "2027-03-31",
    expectedTonnes: 200,
    buyPerTonne: 240_000,
    sellPerTonne: 330_000,
    milestones: [
      { title: "Site licences checked", dueOn: "2026-09-30" },
      { title: "First 100 tonnes graded", dueOn: "2026-11-30" },
      { title: "Full volume graded", dueOn: "2027-01-29" },
      { title: "Ore sold and principal repaid", dueOn: "2027-03-31" },
    ],
  });
  const m1 = await svc.saveDraft(
    db,
    v,
    { transactionId: meridian.id },
    {
      title: "Stockpile inspection, Nasarawa",
      visitedOn: "2026-12-08",
      location: "Grading yard, Nasarawa",
      findings:
        "The weighbridge log shows 120 tonnes received and graded, matching the plan. Site licences were seen and are in date.",
      tonnesToDate: 120,
      tonnesDueByVisit: 120,
      milestoneIds: await steps(meridian.id, 2),
    },
    [pdf("stockpile-inspection.pdf", "Weighbridge total: 120 tonnes", "Licences: seen and in date")],
  );
  await svc.verifyReport(db, v, m1);
  await svc.publishReport(db, v, m1);
  await svc.recordRepayment(db, v, {
    mandateId: await mandateOf(meridian.id),
    amount: 10_000_000,
    paidOn: "2026-11-30",
    reference: "MERID-REP-01",
  });

  // A real published price, copied by hand because no open feed carries Nigerian sesame.
  await db.insert(s.pricePoints).values({
    commodityId: commodity.sesame,
    source: "Nigerian exchange spot, Mansa Markets",
    sourceUrl: "https://www.mansamarkets.com/commodities/sesame/nigeria",
    method: "manual",
    price: 1400,
    currency: "NGN",
    unit: "kg",
    perTonne: 1_400_000,
    perTonneCurrency: "NGN",
    asOf: new Date("2026-12-22"),
  });
  return true;
}
