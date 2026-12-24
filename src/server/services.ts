import { createHash, randomUUID } from "node:crypto";
import { isNotNull, and, asc, desc, eq, gte, inArray, max, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { priceRisk, procurementRisk, repaymentRisk, type Severity } from "@/lib/calc";
import { day, daysTo, naira, pct, today, tonnesText } from "@/lib/format";
import {
  agreementInput,
  commodityInput,
  investorInput,
  manualAlertInput,
  organisationInput,
  recommendationInput,
  repaymentInput,
  reportInput,
  transactionInput,
} from "@/lib/inputs";
import { assertPrudent, Refused, type Viewer } from "./access";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const lockTransaction = async (tx: Tx, id: string) => {
  const [t] = await tx.select().from(s.transactions).where(eq(s.transactions.id, id)).for("update");
  if (!t) throw new Refused("That transaction no longer exists.");
  return t;
};
const log = (
  tx: Tx,
  v: Viewer | null,
  transactionId: string | null,
  action: string,
  summary: string,
  opts: { internal?: boolean; data?: unknown } = {},
) =>
  tx.insert(s.auditLog).values({
    transactionId,
    actorId: v?.userId ?? null,
    action,
    summary,
    internal: opts.internal ?? false,
    data: opts.data ?? null,
  });

export type UploadFile = { name: string; bytes: Buffer };
export const MAX_UPLOAD = 4 * 1024 * 1024;
/** Decide the type from the bytes, never from what the browser claims. */
export function sniff(b: Buffer): string | null {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP")
    return "image/webp";
  return null;
}

/* ---- Records ---- */
export async function createOrganisation(db: Db, v: Viewer, raw: unknown) {
  assertPrudent(v);
  const input = organisationInput.parse(raw);
  const [clash] = await db
    .select({ id: s.organisations.id })
    .from(s.organisations)
    .where(and(sql`lower(${s.organisations.name}) = lower(${input.name})`, isNotNull(s.organisations.checkedAt)));
  if (clash) throw new Refused(`${input.name} already has a profile.`);
  return db.transaction(async (tx) => {
    const [org] = await tx
      .insert(s.organisations)
      .values({ ...input, checkedAt: new Date() })
      .returning();
    await log(tx, v, null, "profile.created", `Created the ${input.kind} profile ${input.name}`, { internal: true });
    return org;
  });
}

export async function updateOrganisation(db: Db, v: Viewer, id: string, raw: unknown) {
  assertPrudent(v);
  const input = organisationInput.omit({ kind: true }).parse(raw);
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(s.organisations).where(eq(s.organisations.id, id)).for("update");
    if (!before) throw new Refused("That profile no longer exists.");
    const [clash] = await tx
      .select({ id: s.organisations.id })
      .from(s.organisations)
      .where(
        and(
          sql`lower(${s.organisations.name}) = lower(${input.name})`,
          ne(s.organisations.id, id),
          isNotNull(s.organisations.checkedAt),
        ),
      );
    if (clash) throw new Refused(`${input.name} already has a profile.`);
    await tx
      .update(s.organisations)
      .set({
        name: input.name,
        sector: input.sector ?? null,
        location: input.location ?? null,
        contactName: input.contactName ?? null,
        contactEmail: input.contactEmail ?? null,
      })
      .where(eq(s.organisations.id, id));
    await log(tx, v, null, "profile.updated", `Updated the profile of ${input.name}`, {
      internal: true,
      data: { before },
    });
  });
}

/** Risks are checked straight away. The sample data skips that, because its reports follow a moment later. */
export async function createTransaction(db: Db, v: Viewer, raw: unknown, checkRisks = true) {
  assertPrudent(v);
  const input = transactionInput.parse(raw);
  const { investorId, contractRef, principal, milestones, ...rest } = input;
  return db.transaction(async (tx) => {
    const orgs = await tx
      .select()
      .from(s.organisations)
      .where(inArray(s.organisations.id, [input.ownerId, investorId]));
    const owner = orgs.find((o) => o.id === input.ownerId && o.kind === "investee");
    const investor = orgs.find((o) => o.id === investorId && o.kind === "investor");
    if (!owner || !investor) throw new Refused("Choose an investee and an investor from the list.");
    if (!owner.checkedAt || !investor.checkedAt)
      throw new Refused("Check the new business under Businesses before you use it.");
    await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
    const [{ last }] = await tx.select({ last: max(s.transactions.ref) }).from(s.transactions);
    const ref = `PM-${String(Number(last?.slice(3) ?? 0) + 1).padStart(4, "0")}`;
    const [t] = await tx
      .insert(s.transactions)
      .values({ ...rest, ref, createdBy: v.userId })
      .returning();
    await tx
      .insert(s.mandates)
      .values({ transactionId: t.id, investorId, contractRef, principal, effectiveFrom: input.startsOn });
    await tx.insert(s.milestones).values(milestones.map(({ title, dueOn }) => ({ title, dueOn, transactionId: t.id })));
    await log(
      tx,
      v,
      t.id,
      "transaction.created",
      `Opened the record for ${owner.name}, financed by ${investor.name} with ${naira(principal)}`,
      { data: { investorId } },
    );
    if (checkRisks) await assessRisk(tx, t.id);
    return t;
  });
}

/** Adds something to trade that has no price feed. Its prices are entered by hand and labelled that way. */
export async function createCommodity(db: Db, v: Viewer, raw: unknown) {
  assertPrudent(v);
  const input = commodityInput.parse(raw),
    slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  if (!slug) throw new Refused("Use letters or numbers in the name.");
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(s.commodities)
      .values({ ...input, slug, staleAfterDays: 7 })
      .onConflictDoNothing()
      .returning();
    if (!made) throw new Refused(`${input.name} is already in the list.`);
    await log(tx, v, null, "commodity.added", `Added ${input.name} to the commodities`, { internal: true });
    return made;
  });
}

/** Changes what was agreed. The old terms stay in the history, with the reason, where both parties can see them. */
export async function changeAgreement(db: Db, v: Viewer, transactionId: string, raw: unknown) {
  assertPrudent(v);
  const { milestones, reason, ...next } = agreementInput.parse(raw);
  return db.transaction(async (tx) => {
    const before = await lockTransaction(tx, transactionId);
    const steps = await tx.select().from(s.milestones).where(eq(s.milestones.transactionId, transactionId));
    const kept = new Set(milestones.flatMap((m) => (m.id ? [m.id] : [])));
    if ([...kept].some((id) => !steps.some((m) => m.id === id)))
      throw new Refused("A milestone does not belong to this transaction.");
    const removed = steps.filter((m) => !kept.has(m.id)),
      added = milestones.filter((m) => !m.id);
    const moved = milestones.filter((m) => {
      const old = steps.find((x) => x.id === m.id);
      return old && (old.title !== m.title || old.dueOn !== m.dueOn);
    });
    if (removed.length) {
      const [used] = await tx
        .select({ id: s.reportMilestones.milestoneId })
        .from(s.reportMilestones)
        .where(
          inArray(
            s.reportMilestones.milestoneId,
            removed.map((m) => m.id),
          ),
        )
        .limit(1);
      if (used)
        throw new Refused(
          `“${removed.find((m) => m.id === used.id)!.title}” is part of a report, so it cannot be removed.`,
        );
    }

    const price = (n?: number | null) => (n ? `${naira(n)} a tonne` : "not set");
    const terms: [string, unknown, unknown, (x: never) => string][] = [
      ["title", before.title, next.title, (x: string) => `“${x}”`],
      ["start date", before.startsOn, next.startsOn, day],
      ["end date", before.endsOn, next.endsOn, day],
      ["agreed volume", before.expectedTonnes, next.expectedTonnes, tonnesText],
      ["buying price", before.buyPerTonne ?? null, next.buyPerTonne ?? null, price],
      ["planned selling price", before.sellPerTonne ?? null, next.sellPerTonne ?? null, price],
      ["volume limit", before.shortfallThresholdPct, next.shortfallThresholdPct, pct],
      ["price limit", before.priceDropThresholdPct, next.priceDropThresholdPct, pct],
    ];
    const changes = terms
      .filter(([, a, b]) => a !== b)
      .map(([label, a, b, say]) => `${label} from ${say(a as never)} to ${say(b as never)}`);
    if (before.activity !== next.activity) changes.push("the commercial activity");
    for (const m of added) changes.push(`added the milestone “${m.title}”`);
    for (const m of removed) changes.push(`removed the milestone “${m.title}”`);
    for (const m of moved) changes.push(`the milestone “${m.title}”, now due ${day(m.dueOn)}`);
    if (!changes.length) throw new Refused("Nothing is different from the current agreement.");

    await tx
      .update(s.transactions)
      .set({ ...next, buyPerTonne: next.buyPerTonne ?? null, sellPerTonne: next.sellPerTonne ?? null })
      .where(eq(s.transactions.id, transactionId));
    for (const m of moved)
      await tx.update(s.milestones).set({ title: m.title, dueOn: m.dueOn }).where(eq(s.milestones.id, m.id!));
    for (const m of removed) {
      await settle(tx, transactionId, `milestone:${m.id}`, null);
      await tx.delete(s.milestones).where(eq(s.milestones.id, m.id));
    }
    if (added.length)
      await tx.insert(s.milestones).values(added.map(({ title, dueOn }) => ({ title, dueOn, transactionId })));
    await log(
      tx,
      v,
      transactionId,
      "agreement.changed",
      `Changed the agreement: ${changes.join("; ")}. Reason: ${reason}`,
      { data: { before: { ...before, milestones: steps }, after: { ...next, milestones } } },
    );
    await assessRisk(tx, transactionId);
  });
}

/** Another investor joins a transaction under their own contract. Investors never see each other's terms. */
export async function addInvestor(db: Db, v: Viewer, raw: unknown) {
  assertPrudent(v);
  const input = investorInput.parse(raw);
  return db.transaction(async (tx) => {
    const t = await lockTransaction(tx, input.transactionId);
    const [org] = await tx
      .select()
      .from(s.organisations)
      .where(and(eq(s.organisations.id, input.investorId), eq(s.organisations.kind, "investor")));
    if (!org) throw new Refused("Choose an investor from the list.");
    if (!org.checkedAt || org.declinedAt)
      throw new Refused("Check the new business under Businesses before you use it.");
    const [already] = await tx
      .select()
      .from(s.mandates)
      .where(and(eq(s.mandates.transactionId, t.id), eq(s.mandates.investorId, org.id)));
    if (already)
      throw new Refused(
        already.endedAt
          ? `${org.name} already had a contract here, and it has ended.`
          : `${org.name} already finances this transaction.`,
      );
    if (input.effectiveFrom > t.endsOn)
      throw new Refused(`This transaction ends on ${day(t.endsOn)}, before that start date.`);
    await tx.insert(s.mandates).values(input);
    await log(tx, v, t.id, "investor.added", `Added ${org.name} as an investor with ${naira(input.principal)}`, {
      data: { investorId: org.id },
    });
    await assessRisk(tx, t.id);
    return org.name;
  });
}

/* ---- Reports: draft, verified, published, then only amended ---- */
const checkMilestones = async (tx: Tx, transactionId: string, ids: string[]) => {
  if (!ids.length) return;
  const rows = await tx
    .select({ id: s.milestones.id })
    .from(s.milestones)
    .where(and(eq(s.milestones.transactionId, transactionId), inArray(s.milestones.id, ids)));
  if (rows.length !== new Set(ids).size) throw new Refused("A milestone does not belong to this transaction.");
};
async function addEvidence(tx: Tx, reportId: string, files: UploadFile[]) {
  if (files.reduce((n, f) => n + f.bytes.length, 0) > MAX_UPLOAD)
    throw new Refused("Files can total 4 MB per save. Save, then add the rest.");
  for (const f of files) {
    const mime = sniff(f.bytes);
    if (!mime) throw new Refused(`${f.name} is not a PDF, JPEG, PNG or WebP file.`);
    await tx.insert(s.evidence).values({
      reportId,
      name: f.name.replace(/[\r\n"\\/]/g, "_").slice(0, 160),
      mime,
      size: f.bytes.length,
      sha256: createHash("sha256").update(f.bytes).digest("hex"),
      bytes: f.bytes,
    });
  }
}
export async function saveDraft(
  db: Db,
  v: Viewer,
  where: { transactionId: string; reportId?: string },
  raw: unknown,
  files: UploadFile[] = [],
) {
  assertPrudent(v);
  const { milestoneIds, ...input } = reportInput.parse(raw);
  return db.transaction(async (tx) => {
    const t = await lockTransaction(tx, where.transactionId);
    await checkMilestones(tx, t.id, milestoneIds);
    const fields = {
      ...input,
      tonnesToDate: input.tonnesToDate ?? null,
      tonnesDueByVisit: input.tonnesDueByVisit ?? null,
    };
    let id = where.reportId;
    if (id) {
      const changed = await tx
        .update(s.reports)
        .set(fields)
        .where(and(eq(s.reports.id, id), eq(s.reports.transactionId, t.id), eq(s.reports.status, "draft")))
        .returning({ id: s.reports.id });
      if (!changed.length) throw new Refused("Only drafts can be edited. Amend the report instead.");
      await tx.delete(s.reportMilestones).where(eq(s.reportMilestones.reportId, id));
      await log(tx, v, t.id, "report.edited", `Edited the draft “${input.title}”`, { internal: true });
    } else {
      id = randomUUID();
      await tx.insert(s.reports).values({ id, seriesId: id, transactionId: t.id, createdBy: v.userId, ...fields });
      await log(tx, v, t.id, "report.drafted", `Drafted “${input.title}”`, { internal: true });
    }
    if (milestoneIds.length)
      await tx
        .insert(s.reportMilestones)
        .values([...new Set(milestoneIds)].map((milestoneId) => ({ reportId: id, milestoneId })));
    await addEvidence(tx, id, files);
    return id;
  });
}
export async function removeEvidence(db: Db, v: Viewer, evidenceId: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ name: s.evidence.name, status: s.reports.status, tx: s.reports.transactionId })
      .from(s.evidence)
      .innerJoin(s.reports, eq(s.reports.id, s.evidence.reportId))
      .where(eq(s.evidence.id, evidenceId))
      .for("update");
    if (!row) throw new Refused("That file is already gone.");
    if (row.status !== "draft") throw new Refused("Evidence on a verified report cannot be removed.");
    await tx.delete(s.evidence).where(eq(s.evidence.id, evidenceId));
    await log(tx, v, row.tx, "evidence.removed", `Removed ${row.name} from a draft`, { internal: true });
  });
}
const lockReport = async (tx: Tx, id: string) => {
  const [r] = await tx.select().from(s.reports).where(eq(s.reports.id, id)).for("update");
  if (!r) throw new Refused("That report no longer exists.");
  return r;
};
export async function verifyReport(db: Db, v: Viewer, id: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const r = await lockReport(tx, id);
    if (r.status !== "draft") throw new Refused("Only a draft can be verified.");
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(s.evidence)
      .where(eq(s.evidence.reportId, id));
    if (!n) throw new Refused("Add at least one file before you verify this report.");
    await tx
      .update(s.reports)
      .set({ status: "verified", verifiedBy: v.userId, verifiedAt: new Date() })
      .where(eq(s.reports.id, id));
    await log(tx, v, r.transactionId, "report.verified", `Verified “${r.title}” (version ${r.version})`, {
      internal: true,
    });
  });
}
export async function returnToDraft(db: Db, v: Viewer, id: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const r = await lockReport(tx, id);
    if (r.status !== "verified") throw new Refused("Only a verified, unpublished report can go back to draft.");
    await tx.update(s.reports).set({ status: "draft", verifiedBy: null, verifiedAt: null }).where(eq(s.reports.id, id));
    await log(tx, v, r.transactionId, "report.returned", `Sent “${r.title}” back to draft`, { internal: true });
  });
}
export async function publishReport(db: Db, v: Viewer, id: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const r = await lockReport(tx, id);
    await lockTransaction(tx, r.transactionId);
    if (r.status !== "verified") throw new Refused("Verify the report before publishing it.");
    if (r.amends) await tx.update(s.reports).set({ status: "superseded" }).where(eq(s.reports.id, r.amends));
    await tx
      .update(s.reports)
      .set({ status: "published", publishedBy: v.userId, publishedAt: new Date() })
      .where(eq(s.reports.id, id));
    await log(
      tx,
      v,
      r.transactionId,
      r.amends ? "report.amended" : "report.published",
      r.amends
        ? `Published version ${r.version} of “${r.title}”. Reason: ${r.amendmentReason}`
        : `Published “${r.title}”`,
      { data: { reportId: id } },
    );
    await assessRisk(tx, r.transactionId);
    return r.transactionId;
  });
}
export async function amendReport(db: Db, v: Viewer, id: string, reason: string) {
  assertPrudent(v);
  const why = agreementInput.shape.reason.parse(reason);
  return db.transaction(async (tx) => {
    const r = await lockReport(tx, id);
    if (r.status !== "published") throw new Refused("Only the current published version can be amended.");
    const [open] = await tx
      .select({ id: s.reports.id })
      .from(s.reports)
      .where(and(eq(s.reports.seriesId, r.seriesId), inArray(s.reports.status, ["draft", "verified"])));
    if (open) throw new Refused("An amendment to this report is already in progress.");
    const newId = randomUUID();
    await tx.insert(s.reports).values({
      id: newId,
      seriesId: r.seriesId,
      version: r.version + 1,
      amends: r.id,
      amendmentReason: why,
      transactionId: r.transactionId,
      title: r.title,
      visitedOn: r.visitedOn,
      location: r.location,
      findings: r.findings,
      tonnesToDate: r.tonnesToDate,
      tonnesDueByVisit: r.tonnesDueByVisit,
      createdBy: v.userId,
    });
    await tx.execute(
      sql`insert into report_milestones (report_id, milestone_id) select ${newId}::uuid, milestone_id from report_milestones where report_id = ${id}::uuid`,
    );
    await tx.execute(
      sql`insert into evidence (id, report_id, name, mime, size, sha256, bytes, uploaded_at) select gen_random_uuid(), ${newId}::uuid, name, mime, size, sha256, bytes, uploaded_at from evidence where report_id = ${id}::uuid`,
    );
    await log(
      tx,
      v,
      r.transactionId,
      "report.amendment_started",
      `Started version ${r.version + 1} of “${r.title}”. Reason: ${why}`,
      { internal: true },
    );
    return newId;
  });
}

/* ---- Money ---- */
export async function recordRepayment(db: Db, v: Viewer, raw: unknown) {
  assertPrudent(v);
  const input = repaymentInput.parse(raw);
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(s.mandates).where(eq(s.mandates.id, input.mandateId)).for("update");
    if (!m || m.endedAt) throw new Refused("That investment is not active.");
    const paid = await tx.select().from(s.repayments).where(eq(s.repayments.mandateId, m.id));
    if (paid.some((p) => p.reference.toLowerCase() === input.reference.toLowerCase()))
      throw new Refused(`A repayment with reference ${input.reference} is already recorded.`);
    const outstanding = m.principal - paid.reduce((n, p) => n + p.amount, 0);
    if (input.amount > outstanding) throw new Refused(`That is more than the ${naira(outstanding)} still outstanding.`);
    await tx.insert(s.repayments).values({ ...input, recordedBy: v.userId });
    await log(
      tx,
      v,
      m.transactionId,
      "repayment.recorded",
      `Recorded a principal repayment of ${naira(input.amount)}. ${outstanding > input.amount ? `${naira(outstanding - input.amount)} is still outstanding` : "Nothing is outstanding now"}`,
      { data: { investorId: m.investorId } },
    );
    await assessRisk(tx, m.transactionId);
    return { transactionId: m.transactionId, outstanding: outstanding - input.amount };
  });
}
export async function endMandate(db: Db, v: Viewer, mandateId: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(s.mandates).where(eq(s.mandates.id, mandateId)).for("update");
    if (!m || m.endedAt) throw new Refused("That access has already ended.");
    const [{ paid }] = await tx
      .select({ paid: sql<string>`coalesce(sum(${s.repayments.amount}),0)` })
      .from(s.repayments)
      .where(eq(s.repayments.mandateId, m.id));
    if (m.principal - Number(paid) > 0) throw new Refused("Access stays in force while principal is outstanding.");
    await tx.update(s.mandates).set({ endedAt: new Date() }).where(eq(s.mandates.id, m.id));
    await log(tx, v, m.transactionId, "access.ended", "Ended the investor’s access: the contract is fully repaid", {
      data: { investorId: m.investorId },
    });
    return m.transactionId;
  });
}

/* ---- Risk ---- */
type Finding = {
  key: string;
  kind: "procurement_shortfall" | "price_drop" | "milestone_overdue" | "repayment_overdue";
  /** Set when only one investor is concerned. */ investorId?: string;
  severity: Severity;
  title: string;
  detail: string;
  measured?: number;
  threshold?: number;
};
const LEVELS: Severity[] = ["watch", "high", "critical"];
const worse = (now: Severity, before: Severity) => LEVELS.indexOf(now) > LEVELS.indexOf(before);
/** Keeps an entry about one investor's contract out of another investor's history. */
const concerning = (investorId?: string | null) => (investorId ? { data: { investorId } } : {});
async function settle(
  tx: Tx,
  transactionId: string,
  prefix: string,
  found: Finding | null,
  why = "back within the agreed limit",
) {
  const [old] = await tx.select().from(s.alerts).where(eq(s.alerts.dedupeKey, prefix)).for("update");
  if (!found) {
    if (!old) return;
    const open = old.status !== "resolved";
    // The cause is gone, so its key is given up. If it ever comes back, that is a new alert that needs its own advice.
    await tx
      .update(s.alerts)
      .set({
        dedupeKey: `${prefix}:ended:${old.id}`,
        ...(open && { status: "resolved" as const, resolvedAt: new Date() }),
      })
      .where(eq(s.alerts.id, old.id));
    if (open)
      await log(
        tx,
        null,
        transactionId,
        "alert.cleared",
        `Cleared the alert “${old.title}”: ${why}`,
        concerning(old.investorId),
      );
    return;
  }
  const values = {
    severity: found.severity,
    title: found.title,
    detail: found.detail,
    measuredPct: found.measured ?? null,
    thresholdPct: found.threshold ?? null,
    investorId: found.investorId ?? null,
  };
  const who = concerning(found.investorId);
  if (!old) {
    await tx.insert(s.alerts).values({ transactionId, dedupeKey: found.key, kind: found.kind, ...values });
    await log(tx, null, transactionId, "alert.raised", `Raised an alert automatically: ${found.title}`, who);
  } else if (old.status !== "resolved") {
    // Both parties hear about it again only when it becomes more serious.
    await tx
      .update(s.alerts)
      .set({ ...values, ...(worse(found.severity, old.severity) && { toldAt: null }) })
      .where(eq(s.alerts.id, old.id));
  } else if ((found.measured ?? 0) > (old.measuredPct ?? 0) || worse(found.severity, old.severity)) {
    // Someone closed it and the cause never went away. It only comes back if things got worse.
    await tx
      .update(s.alerts)
      .set({ ...values, status: "open", resolvedAt: null, raisedAt: new Date(), toldAt: null })
      .where(eq(s.alerts.id, old.id));
    await log(tx, null, transactionId, "alert.reopened", `Reopened an alert automatically: ${found.title}`, who);
  }
}
/** Every contract on a transaction, with what is still owed on it. */
async function contractsOn(tx: Tx, transactionId: string) {
  const rows = await tx
    .select({
      id: s.mandates.id,
      investorId: s.mandates.investorId,
      investor: s.organisations.name,
      ref: s.mandates.contractRef,
      endedAt: s.mandates.endedAt,
      principal: s.mandates.principal,
      paid: sql<string>`coalesce(sum(${s.repayments.amount}), 0)`,
    })
    .from(s.mandates)
    .innerJoin(s.organisations, eq(s.organisations.id, s.mandates.investorId))
    .leftJoin(s.repayments, eq(s.repayments.mandateId, s.mandates.id))
    .where(eq(s.mandates.transactionId, transactionId))
    .groupBy(s.mandates.id, s.organisations.name);
  return rows.map(({ paid, principal, ...c }) => ({ ...c, owed: principal - Number(paid) }));
}
/** Runs every rule for one transaction. Reads published reports only. */
export async function assessRisk(tx: Tx, transactionId: string) {
  const t = await lockTransaction(tx, transactionId);
  const all = await tx.select().from(s.milestones).where(eq(s.milestones.transactionId, t.id));
  const contracts = await contractsOn(tx, t.id),
    late = repaymentRisk(-daysTo(t.endsOn));
  for (const c of contracts)
    await settle(
      tx,
      t.id,
      `repayment:${c.id}`,
      late && c.owed > 0
        ? {
            key: `repayment:${c.id}`,
            kind: "repayment_overdue",
            investorId: c.investorId,
            severity: late,
            title: `${naira(c.owed)} is overdue`,
            detail: `It was due back to ${c.investor} on ${day(t.endsOn)}, under contract ${c.ref}.`,
          }
        : null,
      c.owed > 0 ? `the agreement now ends on ${day(t.endsOn)}` : "the contract is fully repaid",
    );
  if (contracts.every((c) => !c.owed)) {
    // Nobody's money is at risk any more. Alerts a person raised stay until a person closes them.
    for (const key of [`shortfall:${t.id}`, `price:${t.id}`, ...all.map((m) => `milestone:${m.id}`)])
      await settle(tx, t.id, key, null, "the contract is fully repaid");
    return;
  }
  const [count] = await tx
    .select()
    .from(s.reports)
    .where(
      and(
        eq(s.reports.transactionId, t.id),
        eq(s.reports.status, "published"),
        sql`${s.reports.tonnesToDate} is not null`,
      ),
    )
    .orderBy(desc(s.reports.visitedOn), desc(s.reports.publishedAt))
    .limit(1);
  const due = count?.tonnesDueByVisit ?? t.expectedTonnes;
  const short = count ? procurementRisk(due, count.tonnesToDate!, t.shortfallThresholdPct) : null;
  await settle(
    tx,
    t.id,
    `shortfall:${t.id}`,
    short && {
      key: `shortfall:${t.id}`,
      kind: "procurement_shortfall",
      severity: short.severity,
      title: `Procurement is ${pct(short.pct)} short`,
      detail: `Prudent counted ${tonnesText(count.tonnesToDate!)} on ${day(count.visitedOn)}, against ${tonnesText(due)} due. The agreed limit is ${pct(t.shortfallThresholdPct)}.`,
      measured: short.pct,
      threshold: t.shortfallThresholdPct,
    },
  );

  const [latest] = await tx
    .select()
    .from(s.pricePoints)
    .where(eq(s.pricePoints.commodityId, t.commodityId))
    .orderBy(desc(s.pricePoints.asOf))
    .limit(1);
  let drop: Finding | null = null;
  if (latest) {
    const from = new Date(latest.asOf.getTime() - 30 * 86_400_000);
    const [first] = await tx
      .select()
      .from(s.pricePoints)
      .where(
        and(
          eq(s.pricePoints.commodityId, t.commodityId),
          eq(s.pricePoints.source, latest.source),
          gte(s.pricePoints.asOf, from),
        ),
      )
      .orderBy(asc(s.pricePoints.asOf))
      .limit(1);
    const risk =
      first && first.id !== latest.id ? priceRisk(first.perTonne, latest.perTonne, t.priceDropThresholdPct) : null;
    if (risk)
      drop = {
        key: `price:${t.id}`,
        kind: "price_drop",
        severity: risk.severity,
        title: `Market price is down ${pct(risk.pct)}`,
        detail: `${latest.source} moved from ${day(first.asOf)} to ${day(latest.asOf)}. The agreed limit is ${pct(t.priceDropThresholdPct)}.`,
        measured: risk.pct,
        threshold: t.priceDropThresholdPct,
      };
  }
  await settle(tx, t.id, `price:${t.id}`, drop);

  const done = new Set(
    (
      await tx
        .select({ id: s.reportMilestones.milestoneId })
        .from(s.reportMilestones)
        .innerJoin(s.reports, eq(s.reports.id, s.reportMilestones.reportId))
        .where(and(eq(s.reports.transactionId, t.id), eq(s.reports.status, "published")))
    ).map((r) => r.id),
  );
  for (const m of all) {
    const late = m.dueOn < today() && !done.has(m.id);
    await settle(
      tx,
      t.id,
      `milestone:${m.id}`,
      late
        ? {
            key: `milestone:${m.id}`,
            kind: "milestone_overdue",
            severity: "watch",
            title: `“${m.title}” is overdue`,
            detail: `It was due on ${day(m.dueOn)} and no published report confirms it.`,
          }
        : null,
    );
  }
}
export async function assessAll(db: Db) {
  const ids = await db.select({ id: s.transactions.id }).from(s.transactions);
  for (const { id } of ids) await db.transaction((tx) => assessRisk(tx, id));
}
export async function raiseAlert(db: Db, v: Viewer, transactionId: string, raw: unknown) {
  assertPrudent(v);
  const input = manualAlertInput.parse(raw);
  return db.transaction(async (tx) => {
    await lockTransaction(tx, transactionId);
    await tx.insert(s.alerts).values({ transactionId, dedupeKey: `manual:${randomUUID()}`, kind: "manual", ...input });
    await log(tx, v, transactionId, "alert.raised", `Raised an alert: ${input.title}`);
  });
}
/** The investor being asked to act, or null for the investee and Prudent. Nobody who cannot see the alert can be asked. */
async function investorAsked(tx: Tx, a: typeof s.alerts.$inferSelect, owner: string) {
  if (owner === "Prudent") return null;
  const [investee] = await tx
    .select({ name: s.organisations.name })
    .from(s.transactions)
    .innerJoin(s.organisations, eq(s.organisations.id, s.transactions.ownerId))
    .where(eq(s.transactions.id, a.transactionId));
  if (owner === investee.name) return null;
  const asked = (await contractsOn(tx, a.transactionId)).find((c) => c.investor === owner && !c.endedAt);
  if (!asked || (a.investorId && a.investorId !== asked.investorId))
    throw new Refused("Choose who acts from the list.");
  return asked.investorId;
}
export async function recommend(db: Db, v: Viewer, raw: unknown) {
  assertPrudent(v);
  const input = recommendationInput.parse(raw);
  return db.transaction(async (tx) => {
    const [a] = await tx.select().from(s.alerts).where(eq(s.alerts.id, input.alertId)).for("update");
    if (!a) throw new Refused("That alert no longer exists.");
    if (a.status === "resolved") throw new Refused("That alert is already closed.");
    const investorId = await investorAsked(tx, a, input.owner);
    await tx.insert(s.recommendations).values({ ...input, investorId, createdBy: v.userId });
    await tx.update(s.alerts).set({ status: "mitigating" }).where(eq(s.alerts.id, a.id));
    await log(
      tx,
      v,
      a.transactionId,
      "recommendation.added",
      `Recommended to ${input.owner}: ${input.action}`,
      concerning(a.investorId ?? investorId),
    );
    return a.transactionId;
  });
}
export async function resolveAlert(db: Db, v: Viewer, id: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const [a] = await tx.select().from(s.alerts).where(eq(s.alerts.id, id)).for("update");
    if (!a || a.status === "resolved") throw new Refused("That alert is already closed.");
    await tx.update(s.alerts).set({ status: "resolved", resolvedAt: new Date() }).where(eq(s.alerts.id, id));
    await log(tx, v, a.transactionId, "alert.closed", `Closed the alert “${a.title}”`, concerning(a.investorId));
    return a.transactionId;
  });
}
