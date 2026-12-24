import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (v) => v,
  fromDriver: (v) => Buffer.from(v),
});
const at = (name: string) => timestamp(name, { withTimezone: true });
const id = () => uuid("id").primaryKey().defaultRandom();
/** Money is whole kobo. Volumes are tonnes with three decimals. */
const kobo = (name: string) => bigint(name, { mode: "number" });
const tonnes = (name: string) => numeric(name, { precision: 14, scale: 3, mode: "number" });

export const role = pgEnum("role", ["prudent", "investor", "investee"]);
export const orgKind = pgEnum("org_kind", ["investor", "investee"]);
export const reportStatus = pgEnum("report_status", ["draft", "verified", "published", "superseded"]);
export const alertKind = pgEnum("alert_kind", [
  "procurement_shortfall",
  "price_drop",
  "milestone_overdue",
  "repayment_overdue",
  "manual",
]);
export const severity = pgEnum("severity", ["watch", "high", "critical"]);
export const alertStatus = pgEnum("alert_status", ["open", "mitigating", "resolved"]);

export const organisations = pgTable(
  "organisations",
  {
    id: id(),
    kind: orgKind("kind").notNull(),
    name: text("name").notNull(),
    sector: text("sector"),
    location: text("location"),
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    /** Empty until Prudent has checked a business that signed itself up. Only checked ones can be used in a transaction. */
    checkedAt: at("checked_at"),
    /** Who checked it, and how, in their own words. Only Prudent sees this. */
    checkedBy: text("checked_by").references((): AnyPgColumn => user.id),
    checkNote: text("check_note"),
    declinedAt: at("declined_at"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("one_checked_profile_per_name")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.checkedAt} is not null`),
  ],
);

/* ---- Better Auth tables ---- */
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    /** Set when the email service would not write to this person, so they cannot be asked to confirm. */
    emailRefusedAt: at("email_refused_at"),
    image: text("image"),
    /** Empty until someone who signed up has set up their business. */
    role: role("role"),
    orgId: uuid("org_id").references(() => organisations.id),
    joiningAs: orgKind("joining_as"),
    onboardedAt: at("onboarded_at"),
    /** Prudent staff who may manage accounts. */
    isAdmin: boolean("is_admin").notNull().default(false),
    disabledAt: at("disabled_at"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "client_users_have_an_org",
      sql`case when ${t.role} is null then ${t.orgId} is null else (${t.role} = 'prudent') = (${t.orgId} is null) end`,
    ),
    check("only_staff_are_admins", sql`not ${t.isAdmin} or ${t.role} is not distinct from 'prudent'`),
  ],
);
export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: at("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});
export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: at("access_token_expires_at"),
  refreshTokenExpiresAt: at("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: at("expires_at").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

/** One-time links for joining, setting a new password or confirming an email. Only a hash of the link is kept. */
export const accessLinks = pgTable(
  "access_links",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(),
    purpose: text("purpose", { enum: ["join", "reset", "verify"] }).notNull(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    role: role("role"),
    orgId: uuid("org_id").references(() => organisations.id),
    isAdmin: boolean("is_admin").notNull().default(false),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: at("created_at").notNull().defaultNow(),
    expiresAt: at("expires_at").notNull(),
    usedAt: at("used_at"),
  },
  (t) => [index("link_email").on(t.email)],
);
/** Failed sign-ins. Kept in the database so the limit holds across servers. */
export const signInAttempts = pgTable(
  "sign_in_attempts",
  {
    id: id(),
    key: text("key").notNull(),
    at: at("at").notNull().defaultNow(),
  },
  (t) => [index("attempt_key").on(t.key, t.at)],
);

/* ---- Market ---- */
export const commodities = pgTable("commodities", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  benchmark: text("benchmark").notNull(),
  /** False when the benchmark prices a different grade from the goods traded. */
  comparable: boolean("comparable").notNull().default(true),
  /** Days after which a price from this commodity's sources counts as outdated. */
  staleAfterDays: integer("stale_after_days").notNull().default(4),
});
export const pricePoints = pgTable(
  "price_points",
  {
    id: id(),
    commodityId: uuid("commodity_id")
      .notNull()
      .references(() => commodities.id),
    source: text("source").notNull(),
    sourceUrl: text("source_url").notNull(),
    method: text("method", { enum: ["api", "manual"] }).notNull(),
    price: numeric("price", { precision: 18, scale: 4, mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    unit: text("unit").notNull(),
    perTonne: numeric("per_tonne", { precision: 18, scale: 4, mode: "number" }).notNull(),
    perTonneCurrency: text("per_tonne_currency", { enum: ["USD", "NGN"] }).notNull(),
    asOf: at("as_of").notNull(),
    fetchedAt: at("fetched_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("price_point_once").on(t.commodityId, t.source, t.asOf)],
);
export const fxRates = pgTable(
  "fx_rates",
  {
    id: id(),
    pair: text("pair").notNull(),
    rate: numeric("rate", { precision: 18, scale: 6, mode: "number" }).notNull(),
    source: text("source").notNull(),
    asOf: at("as_of").notNull(),
  },
  (t) => [uniqueIndex("fx_once").on(t.pair, t.asOf)],
);
export const feedRuns = pgTable("feed_runs", {
  source: text("source").primaryKey(),
  ok: boolean("ok").notNull(),
  message: text("message").notNull(),
  ranAt: at("ran_at").notNull().defaultNow(),
});

/* ---- Transactions. The investee owns the record. ---- */
export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    ref: text("ref").notNull().unique(),
    title: text("title").notNull(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => organisations.id),
    commodityId: uuid("commodity_id")
      .notNull()
      .references(() => commodities.id),
    activity: text("activity").notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    expectedTonnes: tonnes("expected_tonnes").notNull(),
    buyPerTonne: kobo("buy_per_tonne"),
    sellPerTonne: kobo("sell_per_tonne"),
    shortfallThresholdPct: numeric("shortfall_threshold_pct", { precision: 5, scale: 2, mode: "number" })
      .notNull()
      .default(10),
    priceDropThresholdPct: numeric("price_drop_threshold_pct", { precision: 5, scale: 2, mode: "number" })
      .notNull()
      .default(10),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("tx_owner").on(t.ownerId),
    check("ends_after_start", sql`${t.endsOn} >= ${t.startsOn}`),
    check("expected_positive", sql`${t.expectedTonnes} > 0`),
  ],
);

/** The contract that gives one investor access to one transaction. */
export const mandates = pgTable(
  "mandates",
  {
    id: id(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    investorId: uuid("investor_id")
      .notNull()
      .references(() => organisations.id),
    contractRef: text("contract_ref").notNull(),
    principal: kobo("principal").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    /** Set only by Prudent, and only once nothing is owed. */
    endedAt: at("ended_at"),
  },
  (t) => [
    uniqueIndex("one_mandate_per_investor").on(t.transactionId, t.investorId),
    index("mandate_investor").on(t.investorId),
    check("principal_positive", sql`${t.principal} > 0`),
  ],
);
export const repayments = pgTable(
  "repayments",
  {
    id: id(),
    mandateId: uuid("mandate_id")
      .notNull()
      .references(() => mandates.id),
    amount: kobo("amount").notNull(),
    paidOn: date("paid_on").notNull(),
    reference: text("reference").notNull(),
    recordedBy: text("recorded_by")
      .notNull()
      .references(() => user.id),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("repayment_reference_once").on(t.mandateId, t.reference),
    check("amount_positive", sql`${t.amount} > 0`),
  ],
);
export const milestones = pgTable(
  "milestones",
  {
    id: id(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    title: text("title").notNull(),
    dueOn: date("due_on").notNull(),
  },
  (t) => [index("milestone_tx").on(t.transactionId)],
);

/* ---- Monitoring reports. Published rows never change; amendments are new versions. ---- */
export const reports = pgTable(
  "reports",
  {
    id: id(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    seriesId: uuid("series_id").notNull(),
    version: integer("version").notNull().default(1),
    amends: uuid("amends").references((): AnyPgColumn => reports.id),
    amendmentReason: text("amendment_reason"),
    status: reportStatus("status").notNull().default("draft"),
    title: text("title").notNull(),
    visitedOn: date("visited_on").notNull(),
    location: text("location").notNull(),
    findings: text("findings").notNull(),
    /** Total tonnes procured to date, as counted by Prudent. */
    tonnesToDate: tonnes("tonnes_to_date"),
    /** What should have been procured by this visit. Defaults to the full agreed volume. */
    tonnesDueByVisit: tonnes("tonnes_due_by_visit"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: at("created_at").notNull().defaultNow(),
    verifiedBy: text("verified_by").references(() => user.id),
    verifiedAt: at("verified_at"),
    publishedBy: text("published_by").references(() => user.id),
    publishedAt: at("published_at"),
  },
  (t) => [
    index("report_tx").on(t.transactionId),
    uniqueIndex("one_version").on(t.seriesId, t.version),
    check(
      "published_means_verified",
      sql`${t.status} not in ('published','superseded') or (${t.verifiedAt} is not null and ${t.publishedAt} is not null)`,
    ),
  ],
);
export const reportMilestones = pgTable(
  "report_milestones",
  {
    reportId: uuid("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references(() => milestones.id),
  },
  (t) => [primaryKey({ columns: [t.reportId, t.milestoneId] })],
);
export const evidence = pgTable(
  "evidence",
  {
    id: id(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    bytes: bytea("bytes").notNull(),
    uploadedAt: at("uploaded_at").notNull().defaultNow(),
  },
  (t) => [index("evidence_report").on(t.reportId)],
);

/* ---- Risk ---- */
export const alerts = pgTable(
  "alerts",
  {
    id: id(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    /** Set when it concerns one investor's contract, such as a late repayment. Other investors never see it. */
    investorId: uuid("investor_id").references(() => organisations.id),
    /** One live alert per cause, so re-running the rules never duplicates. */
    dedupeKey: text("dedupe_key").notNull().unique(),
    kind: alertKind("kind").notNull(),
    severity: severity("severity").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull(),
    measuredPct: numeric("measured_pct", { precision: 7, scale: 2, mode: "number" }),
    thresholdPct: numeric("threshold_pct", { precision: 7, scale: 2, mode: "number" }),
    status: alertStatus("status").notNull().default("open"),
    raisedAt: at("raised_at").notNull().defaultNow(),
    resolvedAt: at("resolved_at"),
    /** Set just before both parties are emailed, so nobody is told twice. */
    toldAt: at("told_at"),
  },
  (t) => [index("alert_tx").on(t.transactionId)],
);
export const recommendations = pgTable(
  "recommendations",
  {
    id: id(),
    alertId: uuid("alert_id")
      .notNull()
      .references(() => alerts.id),
    action: text("action").notNull(),
    owner: text("owner").notNull(),
    /** Set when an investor was asked to act. Other investors never see it. */
    investorId: uuid("investor_id").references(() => organisations.id),
    dueOn: date("due_on"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: at("created_at").notNull().defaultNow(),
    toldAt: at("told_at"),
  },
  (t) => [index("rec_alert").on(t.alertId)],
);

/* ---- Append-only history ---- */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    transactionId: uuid("transaction_id").references(() => transactions.id),
    actorId: text("actor_id").references(() => user.id),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    /** Internal entries (drafts, verification) are never shown to clients. */
    internal: boolean("internal").notNull().default(false),
    data: jsonb("data"),
    createdAt: at("created_at").notNull().defaultNow(),
    /** The order things happened in. Entries saved together share the same time. */
    seq: bigserial("seq", { mode: "number" }).notNull(),
  },
  (t) => [index("audit_tx").on(t.transactionId, t.seq)],
);
