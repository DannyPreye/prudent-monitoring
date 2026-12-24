import { and, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { mails, type About, type Advice, type Risk } from "@/emails";
import type { Viewer } from "./access";
import type { Answer } from "./joining";
import { mailReady, sendMail, type Mail } from "./mail";
import { listTransactions, type TransactionSummary } from "./read";
import { siteUrl } from "./site";

/*
 * Emails that follow from a change in the app. They go out after the page has answered, so a slow mail service never
 * holds anyone up, and only to people who are still switched on and have confirmed their address.
 */
const reachable = and(isNull(s.user.disabledAt), eq(s.user.emailVerified, true));
/** One after another, because the mail service limits how many it takes each second. */
const sendAll = async (list: Mail[]) => {
  for (const m of list) await sendMail(m);
};

/* ---- Joining ---- */
/** Someone signed up on their own. Prudent's admins are told, so the check does not wait until one of them signs in. */
export async function tellNewBusiness(db: Db, userId: string) {
  if (!mailReady()) return;
  const [n] = await db
    .select({ person: s.user.name, email: s.user.email, confirmed: s.user.emailVerified, org: s.organisations })
    .from(s.user)
    .innerJoin(s.organisations, eq(s.organisations.id, s.user.orgId))
    .where(and(eq(s.user.id, userId), isNull(s.organisations.checkedAt)));
  if (!n) return;
  const admins = await db
    .select({ name: s.user.name, email: s.user.email })
    .from(s.user)
    .where(and(reachable, eq(s.user.isAdmin, true)));
  const signUp = {
    business: n.org.name,
    side: n.org.kind,
    sector: n.org.sector,
    location: n.org.location,
    person: n.person,
    email: n.email,
    confirmed: n.confirmed,
  };
  await sendAll(
    admins.map((a) => mails.businessWaiting(a.email, a.name, `${siteUrl()}/businesses/${n.org.id}`, signUp)),
  );
}
/** What Prudent decided about a business that signed up. */
export const tellAnswer = ({ answer, business, side, people }: Answer) =>
  sendAll(
    people.map(({ name, email }) =>
      answer === "confirmed"
        ? mails.confirmed(email, name, siteUrl(), business, side)
        : answer === "connected"
          ? mails.connected(email, name, siteUrl(), business)
          : mails.declined(email, name, business),
    ),
  );

/* ---- Records ---- */
type Reader = { email: string; about: About; /** The record exactly as this person sees it. */ t: TransactionSummary };
/**
 * Everyone outside Prudent who can open a transaction. Each comes with the record as the app would show it to them,
 * through the same access rule as every page, so an email can never say more than the app does.
 */
async function readersOf(db: Db, transactionId: string, onlyOrg?: string): Promise<Reader[]> {
  const parties = db
    .select({ id: s.transactions.ownerId })
    .from(s.transactions)
    .where(eq(s.transactions.id, transactionId))
    .union(
      db.select({ id: s.mandates.investorId }).from(s.mandates).where(eq(s.mandates.transactionId, transactionId)),
    );
  const people = await db
    .select({ u: s.user, business: s.organisations.name, side: s.organisations.kind })
    .from(s.user)
    .innerJoin(s.organisations, eq(s.organisations.id, s.user.orgId))
    .where(
      and(
        reachable,
        isNotNull(s.user.onboardedAt),
        inArray(s.user.orgId, parties),
        onlyOrg ? eq(s.user.orgId, onlyOrg) : undefined,
      ),
    );
  const found = await Promise.all(
    people.map(async ({ u, business, side }) => {
      const viewer: Viewer = { userId: u.id, name: u.name, role: side, orgId: u.orgId };
      const [t] = await listTransactions(db, viewer, transactionId);
      return t
        ? [
            {
              email: u.email,
              t,
              about: {
                ref: t.ref,
                owner: t.owner.name,
                commodity: t.commodity.name,
                reader: { name: u.name, business, side },
              },
            },
          ]
        : [];
    }),
  );
  return found.flat();
}

/** A transaction is open, or an investor was added to one. */
export async function tellOpened(db: Db, transactionId: string, onlyOrg?: string) {
  if (!mailReady()) return;
  const url = `${siteUrl()}/transactions/${transactionId}`;
  await sendAll(
    (await readersOf(db, transactionId, onlyOrg)).map(({ email, about, t }) => {
      const first = t.milestones.find((m) => !m.done);
      return mails.opened(email, url, about, {
        title: t.title,
        tonnes: t.expectedTonnes,
        financed: t.principal,
        first: first ? { title: first.title, dueOn: first.dueOn } : null,
      });
    }),
  );
}

/** Emails both parties about every risk and recommendation they have not been told about yet. Safe to run at any time. */
export async function tellRisks(db: Db) {
  if (!mailReady()) return;
  // Marked before sending, so two people working at once cannot send the same email twice.
  const toldAt = new Date();
  const found = await db
    .update(s.alerts)
    .set({ toldAt })
    .where(and(isNull(s.alerts.toldAt), ne(s.alerts.status, "resolved")))
    .returning();
  const advised = await db
    .update(s.recommendations)
    .set({ toldAt })
    .where(isNull(s.recommendations.toldAt))
    .returning();
  const known = advised.length
    ? await db
        .select()
        .from(s.alerts)
        .where(
          and(
            inArray(
              s.alerts.id,
              advised.map((a) => a.alertId),
            ),
            ne(s.alerts.status, "resolved"),
          ),
        )
    : [];
  const readers = new Map<string, Promise<Reader[]>>();
  for (const a of [...found, ...known.filter((k) => !found.some((f) => f.id === k.id))]) {
    const isNew = found.includes(a),
      url = `${siteUrl()}/transactions/${a.transactionId}?tab=risks`;
    const advice: Advice[] = advised
      .filter((r) => r.alertId === a.id)
      .map(({ action, owner, dueOn }) => ({ action, owner, dueOn }));
    if (!readers.has(a.transactionId)) readers.set(a.transactionId, readersOf(db, a.transactionId));
    for (const { email, about, t } of await readers.get(a.transactionId)!) {
      // Only what this person can also see in the app. A late repayment is not another investor's business.
      if (!t.alerts.some((x) => x.id === a.id)) continue;
      const risk: Risk = {
        kind: a.kind,
        severity: a.severity,
        title: a.title,
        detail: a.detail,
        measured: a.measuredPct,
        limit: a.thresholdPct,
        goods: t,
      };
      await sendAll(
        isNew
          ? [
              mails.risk(email, url, about, risk, advice[0]),
              ...advice.slice(1).map((x) => mails.advice(email, url, about, risk, x)),
            ]
          : advice.map((x) => mails.advice(email, url, about, risk, x)),
      );
    }
  }
}
