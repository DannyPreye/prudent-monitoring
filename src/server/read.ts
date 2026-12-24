import { and, asc, count, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { isStale, position } from "@/lib/calc";
import { meantFor, visibleTo, type Viewer } from "./access";

const by = <T, K>(rows: T[], key: (r: T) => K) => {
  const m = new Map<K, T[]>();
  for (const r of rows) (m.get(key(r)) ?? m.set(key(r), []).get(key(r))!).push(r);
  return m;
};

/** Clients never see internal entries, and an investor never sees what concerns another investor. */
const readableHistory = (viewer: Viewer) =>
  viewer.role === "prudent"
    ? undefined
    : and(
        eq(s.auditLog.internal, false),
        viewer.role === "investor"
          ? sql`(${s.auditLog.data}->>'investorId' is null or ${s.auditLog.data}->>'investorId' = ${viewer.orgId})`
          : undefined,
      );

/** Transactions this viewer may see, with every figure derived from the records underneath. */
export async function listTransactions(db: Db, viewer: Viewer, onlyId?: string) {
  const rows = await db
    .select({ t: s.transactions, owner: s.organisations, commodity: s.commodities })
    .from(s.transactions)
    .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
    .innerJoin(s.commodities, eq(s.commodities.id, s.transactions.commodityId))
    .where(and(visibleTo(viewer, db), onlyId ? eq(s.transactions.id, onlyId) : undefined))
    .orderBy(asc(s.transactions.ref));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.t.id);
  // An investor sees its own mandate, never a co-investor's.
  const mine = viewer.role === "investor" ? eq(s.mandates.investorId, viewer.orgId!) : undefined;
  const [mandateRows, repaid, milestones, done, counts, alertRows] = await Promise.all([
    db
      .select({ m: s.mandates, name: s.organisations.name })
      .from(s.mandates)
      .innerJoin(s.organisations, eq(s.organisations.id, s.mandates.investorId))
      .where(and(inArray(s.mandates.transactionId, ids), mine)),
    db
      .select({ id: s.repayments.mandateId, sum: sql<string>`sum(${s.repayments.amount})` })
      .from(s.repayments)
      .innerJoin(s.mandates, eq(s.mandates.id, s.repayments.mandateId))
      .where(and(inArray(s.mandates.transactionId, ids), mine))
      .groupBy(s.repayments.mandateId),
    db.select().from(s.milestones).where(inArray(s.milestones.transactionId, ids)).orderBy(asc(s.milestones.dueOn)),
    db
      .select({ id: s.reportMilestones.milestoneId })
      .from(s.reportMilestones)
      .innerJoin(s.reports, eq(s.reports.id, s.reportMilestones.reportId))
      .where(and(inArray(s.reports.transactionId, ids), eq(s.reports.status, "published"))),
    db
      .select({
        tx: s.reports.transactionId,
        tonnes: s.reports.tonnesToDate,
        due: s.reports.tonnesDueByVisit,
        on: s.reports.visitedOn,
      })
      .from(s.reports)
      .where(
        and(
          inArray(s.reports.transactionId, ids),
          eq(s.reports.status, "published"),
          sql`${s.reports.tonnesToDate} is not null`,
        ),
      )
      .orderBy(desc(s.reports.visitedOn), desc(s.reports.publishedAt)),
    db
      .select()
      .from(s.alerts)
      .where(
        and(
          inArray(s.alerts.transactionId, ids),
          ne(s.alerts.status, "resolved"),
          meantFor(viewer, s.alerts.investorId),
        ),
      )
      .orderBy(desc(s.alerts.severity), desc(s.alerts.raisedAt)),
  ]);
  const paid = new Map(repaid.map((r) => [r.id, Number(r.sum)]));
  const doneIds = new Set(done.map((d) => d.id));
  const mandatesBy = by(mandateRows, (r) => r.m.transactionId),
    milestonesBy = by(milestones, (m) => m.transactionId),
    alertsBy = by(alertRows, (a) => a.transactionId);
  return rows.map(({ t, owner, commodity }) => {
    const investors = (mandatesBy.get(t.id) ?? []).map(({ m, name }) => ({
      ...m,
      name,
      ...position(m.principal, paid.get(m.id) ?? 0),
    }));
    const count = counts.find((c) => c.tx === t.id);
    return {
      ...t,
      owner,
      commodity,
      investors,
      ...position(
        investors.reduce((n, i) => n + i.principal, 0),
        investors.reduce((n, i) => n + i.repaid, 0),
      ),
      verifiedTonnes: count?.tonnes ?? null,
      dueTonnes: count?.due ?? t.expectedTonnes,
      countedOn: count?.on ?? null,
      milestones: (milestonesBy.get(t.id) ?? []).map((m) => ({ ...m, done: doneIds.has(m.id) })),
      alerts: alertsBy.get(t.id) ?? [],
    };
  });
}
export type TransactionSummary = Awaited<ReturnType<typeof listTransactions>>[number];

export async function getTransaction(db: Db, viewer: Viewer, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [base] = await listTransactions(db, viewer, id);
  if (!base) return null;
  const staff = viewer.role === "prudent";
  const visible = staff ? undefined : inArray(s.reports.status, ["published", "superseded"]);
  const [reportRows, files, links, people, repaymentRows, alertRows, recs, history] = await Promise.all([
    db
      .select()
      .from(s.reports)
      .where(and(eq(s.reports.transactionId, id), visible))
      .orderBy(desc(s.reports.visitedOn), desc(s.reports.version)),
    db
      .select({
        id: s.evidence.id,
        reportId: s.evidence.reportId,
        name: s.evidence.name,
        mime: s.evidence.mime,
        size: s.evidence.size,
        sha256: s.evidence.sha256,
      })
      .from(s.evidence)
      .innerJoin(s.reports, eq(s.reports.id, s.evidence.reportId))
      .where(and(eq(s.reports.transactionId, id), visible)),
    db
      .select({ reportId: s.reportMilestones.reportId, id: s.milestones.id, title: s.milestones.title })
      .from(s.reportMilestones)
      .innerJoin(s.milestones, eq(s.milestones.id, s.reportMilestones.milestoneId))
      .where(eq(s.milestones.transactionId, id)),
    db.select({ id: s.user.id, name: s.user.name }).from(s.user).where(eq(s.user.role, "prudent")),
    base.investors.length
      ? db
          .select()
          .from(s.repayments)
          .where(
            inArray(
              s.repayments.mandateId,
              base.investors.map((i) => i.id),
            ),
          )
          .orderBy(desc(s.repayments.paidOn))
      : [],
    db
      .select()
      .from(s.alerts)
      .where(and(eq(s.alerts.transactionId, id), meantFor(viewer, s.alerts.investorId)))
      .orderBy(asc(s.alerts.status), desc(s.alerts.raisedAt)),
    db
      .select({ r: s.recommendations })
      .from(s.recommendations)
      .innerJoin(s.alerts, eq(s.alerts.id, s.recommendations.alertId))
      .where(and(eq(s.alerts.transactionId, id), meantFor(viewer, s.recommendations.investorId)))
      .orderBy(asc(s.recommendations.createdAt)),
    db
      .select()
      .from(s.auditLog)
      .where(and(eq(s.auditLog.transactionId, id), readableHistory(viewer)))
      .orderBy(desc(s.auditLog.seq))
      .limit(200),
  ]);
  const name = new Map(people.map((p) => [p.id, p.name]));
  const who = (id: string | null) => (id ? (name.get(id) ?? "Prudent") : null);
  return {
    ...base,
    reports: reportRows.map((r) => ({
      ...r,
      createdByName: who(r.createdBy),
      verifiedByName: who(r.verifiedBy),
      publishedByName: who(r.publishedBy),
      evidence: files.filter((f) => f.reportId === r.id),
      milestones: links.filter((l) => l.reportId === r.id),
    })),
    repayments: repaymentRows,
    allAlerts: alertRows.map((a) => ({
      ...a,
      recommendations: recs.filter((x) => x.r.alertId === a.id).map((x) => x.r),
    })),
    history: history.map((h) => ({ ...h, actor: who(h.actorId) ?? "System" })),
    market: await getMarket(db, base.commodityId),
  };
}
export type TransactionDetail = NonNullable<Awaited<ReturnType<typeof getTransaction>>>;

/** Evidence follows the report it belongs to: unpublished files are Prudent-only. */
export async function getEvidenceFile(db: Db, viewer: Viewer, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db
    .select({ name: s.evidence.name, mime: s.evidence.mime, bytes: s.evidence.bytes })
    .from(s.evidence)
    .innerJoin(s.reports, eq(s.reports.id, s.evidence.reportId))
    .innerJoin(s.transactions, eq(s.transactions.id, s.reports.transactionId))
    .where(
      and(
        eq(s.evidence.id, id),
        visibleTo(viewer, db),
        viewer.role === "prudent" ? undefined : inArray(s.reports.status, ["published", "superseded"]),
      ),
    );
  return row ?? null;
}

export async function getMarket(db: Db, commodityId: string) {
  const [[commodity], points, [fx]] = await Promise.all([
    db.select().from(s.commodities).where(eq(s.commodities.id, commodityId)),
    db
      .select()
      .from(s.pricePoints)
      .where(eq(s.pricePoints.commodityId, commodityId))
      .orderBy(desc(s.pricePoints.asOf))
      .limit(200),
    db.select().from(s.fxRates).where(eq(s.fxRates.pair, "USDNGN")).orderBy(desc(s.fxRates.asOf)).limit(1),
  ]);
  const latest = points[0] ?? null;
  const toNgn = (p: (typeof points)[number]) =>
    p.perTonneCurrency === "NGN" ? p.perTonne : fx ? p.perTonne * fx.rate : null;
  const sources = [...by(points, (p) => p.source).values()].map((l) => l[0]);
  return {
    commodity,
    latest,
    fx: fx ?? null,
    stale: latest ? isStale(latest.asOf, new Date(), commodity.staleAfterDays) : false,
    nairaPerTonne: latest ? toNgn(latest) : null,
    others: sources.filter((p) => p.source !== latest?.source).map((p) => ({ ...p, naira: toNgn(p) })),
    series: latest
      ? points
          .filter((p) => p.source === latest.source)
          .map((p) => ({ at: p.asOf, value: p.perTonne }))
          .reverse()
      : [],
  };
}
export type Market = Awaited<ReturnType<typeof getMarket>>;

/** Clients see the goods they trade. Until they have a transaction, they see everything Prudent follows. */
export async function listMarkets(db: Db, viewer: Viewer, list?: { commodityId: string }[]) {
  const traded =
    viewer.role === "prudent"
      ? []
      : [...new Set((list ?? (await listTransactions(db, viewer))).map((t) => t.commodityId))];
  const ids = traded.length
    ? traded
    : (await db.select({ id: s.commodities.id }).from(s.commodities).orderBy(asc(s.commodities.name))).map((c) => c.id);
  return Promise.all(ids.map((id) => getMarket(db, id)));
}
export const listFeedRuns = (db: Db) => db.select().from(s.feedRuns).orderBy(asc(s.feedRuns.source));

/* ---- Across every transaction the viewer may see ---- */
const aboutTransaction = {
  transactionId: s.transactions.id,
  ref: s.transactions.ref,
  transaction: s.transactions.title,
  owner: s.organisations.name,
  commodity: s.commodities.name,
  slug: s.commodities.slug,
};

/** Clients get the current published version of each report. Prudent also gets drafts. */
export async function listReports(db: Db, viewer: Viewer) {
  const files = db
    .select({ reportId: s.evidence.reportId, n: count().as("n") })
    .from(s.evidence)
    .groupBy(s.evidence.reportId)
    .as("files");
  return db
    .select({
      id: s.reports.id,
      title: s.reports.title,
      status: s.reports.status,
      version: s.reports.version,
      visitedOn: s.reports.visitedOn,
      location: s.reports.location,
      findings: s.reports.findings,
      tonnes: s.reports.tonnesToDate,
      due: s.reports.tonnesDueByVisit,
      expected: s.transactions.expectedTonnes,
      limit: s.transactions.shortfallThresholdPct,
      publishedAt: s.reports.publishedAt,
      files: sql<number>`coalesce(${files.n}, 0)`.mapWith(Number),
      ...aboutTransaction,
    })
    .from(s.reports)
    .innerJoin(s.transactions, eq(s.transactions.id, s.reports.transactionId))
    .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
    .innerJoin(s.commodities, eq(s.commodities.id, s.transactions.commodityId))
    .leftJoin(files, eq(files.reportId, s.reports.id))
    .where(
      and(
        visibleTo(viewer, db),
        viewer.role === "prudent" ? ne(s.reports.status, "superseded") : eq(s.reports.status, "published"),
      ),
    )
    .orderBy(desc(s.reports.visitedOn), desc(s.reports.createdAt));
}
export type ReportRow = Awaited<ReturnType<typeof listReports>>[number];

/** Every alert with its recommendations: open first, then the most serious. */
export async function listRisks(db: Db, viewer: Viewer) {
  const rows = await db
    .select({ a: s.alerts, ...aboutTransaction })
    .from(s.alerts)
    .innerJoin(s.transactions, eq(s.transactions.id, s.alerts.transactionId))
    .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
    .innerJoin(s.commodities, eq(s.commodities.id, s.transactions.commodityId))
    .where(and(visibleTo(viewer, db), meantFor(viewer, s.alerts.investorId)))
    .orderBy(asc(s.alerts.status), desc(s.alerts.severity), desc(s.alerts.raisedAt));
  if (!rows.length) return [];
  const recs = by(
    await db
      .select()
      .from(s.recommendations)
      .where(
        and(
          inArray(
            s.recommendations.alertId,
            rows.map((r) => r.a.id),
          ),
          meantFor(viewer, s.recommendations.investorId),
        ),
      )
      .orderBy(asc(s.recommendations.createdAt)),
    (r) => r.alertId,
  );
  return rows.map(({ a, ...about }) => ({ ...a, ...about, recommendations: recs.get(a.id) ?? [] }));
}
export type RiskRow = Awaited<ReturnType<typeof listRisks>>[number];

/** The latest changes, newest first. Prudent also sees changes to businesses and accounts. */
export async function listActivity(db: Db, viewer: Viewer, limit = 100) {
  const mine = viewer.role === "prudent" ? undefined : and(isNotNull(s.auditLog.transactionId), visibleTo(viewer, db));
  return db
    .select({
      id: s.auditLog.id,
      action: s.auditLog.action,
      summary: s.auditLog.summary,
      internal: s.auditLog.internal,
      createdAt: s.auditLog.createdAt,
      actor: s.user.name,
      transactionId: s.transactions.id,
      transaction: s.transactions.title,
    })
    .from(s.auditLog)
    .leftJoin(s.transactions, eq(s.transactions.id, s.auditLog.transactionId))
    .leftJoin(s.user, eq(s.user.id, s.auditLog.actorId))
    .where(and(mine, readableHistory(viewer)))
    .orderBy(desc(s.auditLog.seq))
    .limit(limit);
}
export type ActivityRow = Awaited<ReturnType<typeof listActivity>>[number];

/** Numbers beside the menu items, so people can see where they are needed. */
export async function countWaiting(db: Db, viewer: Viewer) {
  const n = async (q: Promise<{ n: number }[]>) => (await q)[0].n;
  const openAlerts = n(
    db
      .select({ n: count() })
      .from(s.alerts)
      .innerJoin(s.transactions, eq(s.transactions.id, s.alerts.transactionId))
      .where(and(visibleTo(viewer, db), meantFor(viewer, s.alerts.investorId), ne(s.alerts.status, "resolved"))),
  );
  if (viewer.role !== "prudent") return { risks: await openAlerts, reports: 0, businesses: 0 };
  const [risks, reports, businesses] = await Promise.all([
    openAlerts,
    n(
      db
        .select({ n: count() })
        .from(s.reports)
        .where(inArray(s.reports.status, ["draft", "verified"])),
    ),
    n(
      db
        .select({ n: count() })
        .from(s.organisations)
        .where(and(isNull(s.organisations.checkedAt), isNull(s.organisations.declinedAt))),
    ),
  ]);
  return { risks, reports, businesses };
}

/** What Prudent should do next, most urgent first. */
export async function getDesk(db: Db) {
  const cols = {
    id: s.reports.id,
    title: s.reports.title,
    version: s.reports.version,
    status: s.reports.status,
    visitedOn: s.reports.visitedOn,
    transactionId: s.reports.transactionId,
    ref: s.transactions.ref,
    owner: s.organisations.name,
  };
  const pending = db
    .select(cols)
    .from(s.reports)
    .innerJoin(s.transactions, eq(s.transactions.id, s.reports.transactionId))
    .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
    .where(inArray(s.reports.status, ["draft", "verified"]))
    .orderBy(asc(s.reports.createdAt));
  const alerts = db
    .select({ a: s.alerts, ref: s.transactions.ref, owner: s.organisations.name })
    .from(s.alerts)
    .innerJoin(s.transactions, eq(s.transactions.id, s.alerts.transactionId))
    .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
    .where(eq(s.alerts.status, "open"))
    .orderBy(desc(s.alerts.severity), desc(s.alerts.raisedAt));
  const [reports, open] = await Promise.all([pending, alerts]);
  return { pending: reports, alerts: open };
}
export async function listOrganisations(db: Db) {
  const rows = await db
    .select({ org: s.organisations, checkedByName: s.user.name })
    .from(s.organisations)
    .leftJoin(s.user, eq(s.user.id, s.organisations.checkedBy))
    .where(isNull(s.organisations.declinedAt))
    .orderBy(asc(s.organisations.name));
  return rows.map(({ org, checkedByName }) => ({ ...org, checkedByName }));
}
export const listCommodities = (db: Db) => db.select().from(s.commodities).orderBy(asc(s.commodities.name));

/** Businesses whose person has proved they own their email address. */
export const orgsWithConfirmedEmail = async (db: Db) =>
  new Set((await db.select({ id: s.user.orgId }).from(s.user).where(eq(s.user.emailVerified, true))).map((u) => u.id));

/** A client's own business, for the page they see before any transaction exists. */
export const getOwnBusiness = async (db: Db, v: Viewer) =>
  (v.orgId
    ? (
        await db
          .select({
            name: s.organisations.name,
            createdAt: s.organisations.createdAt,
            checkedAt: s.organisations.checkedAt,
            contracts: db.$count(s.mandates, eq(s.mandates.investorId, s.organisations.id)),
          })
          .from(s.organisations)
          .where(eq(s.organisations.id, v.orgId))
      )[0]
    : undefined) ?? null;
