import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, asc, count, desc, eq, gt, inArray, isNull, like, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { assertAdmin, Refused, type Viewer } from "./access";
import { MAX_PASSWORD, MIN_PASSWORD, strength } from "@/lib/password";
import { isLockedDemo } from "./demo";

const JOIN_HOURS = 72,
  RESET_HOURS = 1;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);
type Writer = Pick<Db, "insert">;
export const note = (db: Writer, actorId: string | null, action: string, summary: string) =>
  db.insert(s.auditLog).values({ actorId, action, summary, internal: true });

export const passwordRule = z
  .string()
  .min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters. A few unrelated words work well.`)
  .max(MAX_PASSWORD, "That password is too long.")
  .refine(
    (p) => p.length < MIN_PASSWORD || strength(p).level > 0,
    "That is too easy to guess. Avoid common words and runs like 1234.",
  );
export const newPassword = z
  .object({
    password: passwordRule,
    again: z.string(),
  })
  .refine((v) => v.password === v.again, { path: ["again"], message: "The two passwords do not match." });
const inviteInput = z.object({
  name: z.string().trim().min(1, "Enter their name.").max(120, "Use 120 characters or fewer."),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.")),
  /** Prudent sees everything, so it has to be chosen by name and is never the fallback. */
  orgId: z
    .string("Choose where they belong.")
    .refine((v) => v === "prudent" || z.uuid().safeParse(v).success, "Choose where they belong.")
    .transform((v) => (v === "prudent" ? null : v)),
  isAdmin: z.preprocess((v) => v === "1", z.boolean()),
});

/* ---- Slowing down guesses ---- */
const WINDOW_MIN = 15,
  PER_PAIR = 5,
  PER_ADDRESS = 30,
  PER_ACCOUNT = 50;
/** Counts the attempt before checking the password, so parallel guesses cannot slip through. */
export async function startAttempt(db: Db, email: string, address: string) {
  const since = new Date(Date.now() - WINDOW_MIN * 60_000);
  const pair = `pair:${hash(`${email}|${address}`)}`,
    limits: [string, number][] = [
      [pair, PER_PAIR],
      [`from:${hash(address)}`, PER_ADDRESS],
      [`to:${hash(email)}`, PER_ACCOUNT],
    ];
  await db.delete(s.signInAttempts).where(lt(s.signInAttempts.at, since));
  const mine = await db
    .insert(s.signInAttempts)
    .values(limits.map(([key]) => ({ key })))
    .returning({ id: s.signInAttempts.id });
  for (const [key, max] of limits) {
    const [{ n }] = await db
      .select({ n: count() })
      .from(s.signInAttempts)
      .where(and(eq(s.signInAttempts.key, key), gt(s.signInAttempts.at, since)));
    if (n > max) throw new Refused(`Too many attempts. Wait ${WINDOW_MIN} minutes, then try again.`);
  }
  return {
    succeeded: async () => {
      await db
        .delete(s.signInAttempts)
        .where(or(eq(s.signInAttempts.key, pair), ...mine.map((m) => eq(s.signInAttempts.id, m.id))));
    },
  };
}

/** Counts every use, successful or not. For actions that cost something, such as sending an email. */
export async function limit(db: Db, what: string, who: string, most: number) {
  const key = `${what}:${hash(who)}`,
    since = new Date(Date.now() - WINDOW_MIN * 60_000);
  await db.insert(s.signInAttempts).values({ key });
  const [{ n }] = await db
    .select({ n: count() })
    .from(s.signInAttempts)
    .where(and(eq(s.signInAttempts.key, key), gt(s.signInAttempts.at, since)));
  if (n > most) throw new Refused(`Too many tries. Wait ${WINDOW_MIN} minutes, then try again.`);
}

/* ---- One-time links ---- */
export async function invite(db: Db, v: Viewer, raw: unknown) {
  assertAdmin(v);
  const input = inviteInput.parse(raw),
    token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    const [org] = input.orgId ? await tx.select().from(s.organisations).where(eq(s.organisations.id, input.orgId)) : [];
    if (input.orgId && (!org || org.declinedAt)) throw new Refused("That profile no longer exists.");
    const [taken] = await tx.select({ id: s.user.id }).from(s.user).where(eq(s.user.email, input.email));
    if (taken) throw new Refused(`${input.email} already has an account.`);
    // A newer invitation replaces an older one, so only one link ever works.
    await tx.delete(s.accessLinks).where(and(eq(s.accessLinks.email, input.email), isNull(s.accessLinks.usedAt)));
    await tx
      .insert(s.accessLinks)
      .values({
        tokenHash: hash(token),
        purpose: "join",
        email: input.email,
        name: input.name,
        role: org ? org.kind : "prudent",
        orgId: org?.id ?? null,
        isAdmin: !org && input.isAdmin,
        createdBy: v.userId,
        expiresAt: later(JOIN_HOURS),
      });
    await note(
      tx,
      v.userId,
      "account.invited",
      `Invited ${input.name} to ${org?.name ?? (input.isAdmin ? "Prudent as an admin" : "Prudent")}`,
    );
  });
  return token;
}
export async function resetLink(db: Db, v: Viewer, userId: string) {
  assertAdmin(v);
  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    const [u] = await tx.select().from(s.user).where(eq(s.user.id, userId));
    if (!u) throw new Refused("That account no longer exists.");
    if (u.disabledAt) throw new Refused("Switch the account on first.");
    if (isLockedDemo(u.email)) throw new Refused("This is a shared demo account, so its password cannot be changed.");
    await tx.delete(s.accessLinks).where(and(eq(s.accessLinks.email, u.email), isNull(s.accessLinks.usedAt)));
    await tx
      .insert(s.accessLinks)
      .values({
        tokenHash: hash(token),
        purpose: "reset",
        email: u.email,
        name: u.name,
        role: u.role,
        orgId: u.orgId,
        userId: u.id,
        createdBy: v.userId,
        expiresAt: later(RESET_HOURS),
      });
    await note(tx, v.userId, "account.reset_issued", `Made a new password link for ${u.name}`);
  });
  return token;
}
export async function cancelInvite(db: Db, v: Viewer, id: string) {
  assertAdmin(v);
  const [gone] = await db
    .delete(s.accessLinks)
    .where(and(eq(s.accessLinks.id, id), isNull(s.accessLinks.usedAt)))
    .returning();
  if (!gone) throw new Refused("That invitation was already used or cancelled.");
  await note(db, v.userId, "account.invite_cancelled", `Cancelled the invitation for ${gone.name}`);
}
/** Makes a link a person asked for themselves. It only ever travels by email. */
async function ownLink(db: Db, u: typeof s.user.$inferSelect, purpose: "reset" | "verify", hours: number) {
  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    await tx
      .delete(s.accessLinks)
      .where(and(eq(s.accessLinks.userId, u.id), eq(s.accessLinks.purpose, purpose), isNull(s.accessLinks.usedAt)));
    await tx
      .insert(s.accessLinks)
      .values({
        tokenHash: hash(token),
        purpose,
        email: u.email,
        name: u.name,
        userId: u.id,
        createdBy: u.id,
        expiresAt: later(hours),
      });
  });
  return { token, name: u.name, email: u.email };
}
/** Null when there is nobody to send to. The caller must answer the same way either way. */
export async function forgot(db: Db, email: string) {
  const [u] = await db.select().from(s.user).where(eq(s.user.email, email));
  if (!u || u.disabledAt || isLockedDemo(u.email)) return null;
  await note(db, u.id, "account.reset_requested", `${u.name} asked for a new password by email`);
  return ownLink(db, u, "reset", RESET_HOURS);
}
export async function verification(db: Db, userId: string) {
  const [u] = await db.select().from(s.user).where(eq(s.user.id, userId));
  return !u || u.disabledAt || u.emailVerified ? null : ownLink(db, u, "verify", 24);
}
/** The email never left, so its link is dropped and nobody is told that it was sent. */
export async function notSent(db: Db, userId: string, token: string, unreachable: boolean) {
  await db.transaction(async (tx) => {
    await tx.delete(s.accessLinks).where(eq(s.accessLinks.tokenHash, hash(token)));
    if (unreachable) await tx.update(s.user).set({ emailRefusedAt: new Date() }).where(eq(s.user.id, userId));
  });
}
export const linkWaiting = async (db: Db, userId: string) =>
  !!(
    await db
      .select({ id: s.accessLinks.id })
      .from(s.accessLinks)
      .where(
        and(
          eq(s.accessLinks.userId, userId),
          eq(s.accessLinks.purpose, "verify"),
          isNull(s.accessLinks.usedAt),
          gt(s.accessLinks.expiresAt, new Date()),
        ),
      )
      .limit(1)
  ).length;
export async function confirmEmail(db: Db, token: string) {
  await db.transaction(async (tx) => {
    const [l] = await tx.update(s.accessLinks).set({ usedAt: new Date() }).where(usable(token, "verify")).returning();
    if (!l) throw new Refused("This link has expired or was already used. Sign in to get a new one.");
    await tx
      .update(s.user)
      .set({ emailVerified: true })
      .where(and(eq(s.user.id, l.userId!), eq(s.user.email, l.email)));
    await note(tx, l.userId, "account.email_confirmed", `${l.name} confirmed their email`);
  });
}
const usable = (token: string, ...purposes: ("join" | "reset" | "verify")[]) =>
  and(
    inArray(s.accessLinks.purpose, purposes),
    eq(s.accessLinks.tokenHash, hash(token)),
    isNull(s.accessLinks.usedAt),
    gt(s.accessLinks.expiresAt, new Date()),
  );
export async function readLink(db: Db, token: string, ...purposes: ("join" | "reset" | "verify")[]) {
  const [l] = await db
    .select({
      purpose: s.accessLinks.purpose,
      email: s.accessLinks.email,
      name: s.accessLinks.name,
      org: s.organisations.name,
      isAdmin: s.accessLinks.isAdmin,
    })
    .from(s.accessLinks)
    .leftJoin(s.organisations, eq(s.organisations.id, s.accessLinks.orgId))
    .where(usable(token, ...(purposes.length ? purposes : (["join", "reset"] as const))));
  return l ?? null;
}
export async function accept(db: Db, token: string, raw: unknown) {
  const { password } = newPassword.parse(raw),
    hashed = await hashPassword(password);
  return db.transaction(async (tx) => {
    // Marking it used first means two people opening the same link cannot both succeed.
    const [l] = await tx
      .update(s.accessLinks)
      .set({ usedAt: new Date() })
      .where(usable(token, "join", "reset"))
      .returning();
    if (!l) throw new Refused("This link has expired or was already used. Ask Prudent for a new one.");
    if (l.purpose === "join") {
      const id = randomUUID();
      const made = await tx
        .insert(s.user)
        .values({
          id,
          name: l.name,
          email: l.email,
          emailVerified: true,
          role: l.role,
          orgId: l.orgId,
          isAdmin: l.isAdmin,
          onboardedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: s.user.id });
      if (!made.length) throw new Refused("This email already has an account. Sign in instead.");
      await tx
        .insert(s.account)
        .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hashed });
      await note(tx, id, "account.joined", `${l.name} joined`);
    } else {
      const [u] = await tx.select().from(s.user).where(eq(s.user.id, l.userId!)).for("update");
      if (!u || u.disabledAt) throw new Refused("This account is switched off. Ask Prudent for help.");
      await tx
        .update(s.account)
        .set({ password: hashed, updatedAt: new Date() })
        .where(and(eq(s.account.userId, u.id), eq(s.account.providerId, "credential")));
      // They asked for it themselves and it came by email, so the address is theirs.
      if (l.createdBy === u.id) await tx.update(s.user).set({ emailVerified: true }).where(eq(s.user.id, u.id));
      await tx.delete(s.session).where(eq(s.session.userId, u.id));
      await note(tx, u.id, "account.password_reset", `${u.name} chose a new password`);
    }
    return { email: l.email, name: l.name, reset: l.purpose === "reset" };
  });
}

/* ---- Switching off, and sessions ---- */
export async function setEnabled(db: Db, v: Viewer, userId: string, on: boolean) {
  assertAdmin(v);
  await db.transaction(async (tx) => {
    // Serialised, so two admins cannot switch each other off at the same moment.
    await tx.execute(sql`select pg_advisory_xact_lock(7302)`);
    const [me] = await tx
      .select({ admin: s.user.isAdmin, off: s.user.disabledAt })
      .from(s.user)
      .where(eq(s.user.id, v.userId));
    if (!me?.admin || me.off) throw new Refused("Your own account can no longer do this.");
    const [u] = await tx.select().from(s.user).where(eq(s.user.id, userId)).for("update");
    if (!u) throw new Refused("That account no longer exists.");
    if (u.id === v.userId) throw new Refused("You cannot switch off your own account.");
    if (isLockedDemo(u.email)) throw new Refused("This is a shared demo account, so it stays on.");
    if (on && u.orgId) {
      const [org] = await tx
        .select({ declined: s.organisations.declinedAt })
        .from(s.organisations)
        .where(eq(s.organisations.id, u.orgId));
      if (org?.declined) throw new Refused("Their business was declined, so the account stays off.");
    }
    await tx
      .update(s.user)
      .set({ disabledAt: on ? null : new Date() })
      .where(eq(s.user.id, u.id));
    if (!on) {
      await tx.delete(s.session).where(eq(s.session.userId, u.id));
      await tx.delete(s.accessLinks).where(and(eq(s.accessLinks.email, u.email), isNull(s.accessLinks.usedAt)));
    }
    await note(
      tx,
      v.userId,
      on ? "account.enabled" : "account.disabled",
      `Switched ${on ? "on" : "off"} the account of ${u.name}`,
    );
  });
}
export const endSessions = (db: Db, userId: string, keepId?: string) =>
  db.delete(s.session).where(and(eq(s.session.userId, userId), keepId ? ne(s.session.id, keepId) : undefined));
export const listSessions = (db: Db, userId: string) =>
  db
    .select({
      id: s.session.id,
      userAgent: s.session.userAgent,
      createdAt: s.session.createdAt,
      updatedAt: s.session.updatedAt,
    })
    .from(s.session)
    .where(and(eq(s.session.userId, userId), gt(s.session.expiresAt, new Date())))
    .orderBy(desc(s.session.updatedAt));

export async function listPeople(db: Db, v: Viewer) {
  assertAdmin(v);
  const [users, invites, history] = await Promise.all([
    db
      .select({
        id: s.user.id,
        name: s.user.name,
        email: s.user.email,
        role: s.user.role,
        orgId: s.user.orgId,
        isAdmin: s.user.isAdmin,
        disabledAt: s.user.disabledAt,
      })
      .from(s.user)
      .orderBy(asc(s.user.name)),
    db
      .select({
        id: s.accessLinks.id,
        name: s.accessLinks.name,
        email: s.accessLinks.email,
        orgId: s.accessLinks.orgId,
        expiresAt: s.accessLinks.expiresAt,
      })
      .from(s.accessLinks)
      .where(
        and(eq(s.accessLinks.purpose, "join"), isNull(s.accessLinks.usedAt), gt(s.accessLinks.expiresAt, new Date())),
      )
      .orderBy(asc(s.accessLinks.name)),
    db
      .select({ id: s.auditLog.id, summary: s.auditLog.summary, at: s.auditLog.createdAt, by: s.user.name })
      .from(s.auditLog)
      .leftJoin(s.user, eq(s.user.id, s.auditLog.actorId))
      .where(like(s.auditLog.action, "account.%"))
      .orderBy(desc(s.auditLog.seq))
      .limit(12),
  ]);
  return { users: users.map((u) => ({ ...u, demo: isLockedDemo(u.email) })), invites, history };
}
