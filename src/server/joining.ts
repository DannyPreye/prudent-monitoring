import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { ownWords, strength } from "@/lib/password";
import { assertAdmin, assertPrudent, Refused, type Viewer } from "./access";
import { limit, note, passwordRule } from "./people";

const signUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(120, "That name is too long."),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.")),
  password: passwordRule,
  again: z.string("Enter the password again."),
}).refine((v) => v.password === v.again, { path: ["again"], message: "The two passwords do not match.", when: ({ value }) => !!(value as { password?: unknown }).password })
  .refine((v) => strength(v.password, ownWords(v.name, v.email)).level > 0, { path: ["password"], message: "That is too easy to guess. Leave out your own name and email." });
const sideInput = z.object({ side: z.enum(["investor", "investee"], "Choose the one that fits you.") });
const businessInput = z.object({
  business: z.string().trim().min(2, "Enter the name of your business.").max(120, "That name is too long."),
  sector: z.string().trim().min(2, "Tell us what you trade or finance.").max(120, "Keep this under 120 characters."),
  location: z.string().trim().min(2, "Enter a town or city.").max(120, "Keep this under 120 characters."),
});

/** Opens an account that can see nothing yet. Role and business are never read from the form. */
export async function signUp(db: Db, address: string, raw: unknown) {
  const input = signUpInput.parse(raw);
  await limit(db, "signup", address, 10);
  const id = randomUUID(), password = await hashPassword(input.password);
  await db.transaction(async (tx) => {
    const made = await tx.insert(s.user).values({ id, name: input.name, email: input.email }).onConflictDoNothing().returning({ id: s.user.id });
    if (!made.length) throw new Refused("That email already has an account. Sign in instead.");
    await tx.insert(s.account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password });
    await note(tx, id, "account.signed_up", `${input.name} signed up`);
  });
  return { id, email: input.email };
}

/* ---- Welcome steps. Each is saved, so people can stop and come back. ---- */
const settingUp = (userId: string) => and(eq(s.user.id, userId), isNull(s.user.role), isNull(s.user.orgId), isNull(s.user.disabledAt));
const alreadySet = () => new Refused("Your business is already set up.");
export async function chooseSide(db: Db, userId: string, raw: unknown) {
  const { side } = sideInput.parse(raw);
  const done = await db.update(s.user).set({ joiningAs: side }).where(settingUp(userId)).returning({ id: s.user.id });
  if (!done.length) throw alreadySet();
}
export async function saveBusiness(db: Db, userId: string, raw: unknown) {
  const input = businessInput.parse(raw);
  await db.transaction(async (tx) => {
    const [u] = await tx.select().from(s.user).where(settingUp(userId)).for("update");
    if (!u) throw alreadySet();
    if (!u.joiningAs) throw new Refused("Choose what you do first.");
    // Always a new, unchecked business. A matching name is flagged to Prudent, not to the person signing up,
    // so nobody can use this form to find out who Prudent works with.
    const [org] = await tx.insert(s.organisations).values({ kind: u.joiningAs, name: input.business, sector: input.sector, location: input.location, contactName: u.name, contactEmail: u.email }).returning();
    await tx.update(s.user).set({ role: u.joiningAs, orgId: org.id }).where(eq(s.user.id, u.id));
    await note(tx, u.id, "account.business_added", `${u.name} added ${org.name} as an ${org.kind}`);
  });
}
export async function finish(db: Db, userId: string) {
  const done = await db.update(s.user).set({ onboardedAt: new Date() }).where(and(eq(s.user.id, userId), isNotNull(s.user.role), isNull(s.user.onboardedAt))).returning({ id: s.user.id });
  if (!done.length) throw new Refused("Add your business first.");
}

/* ---- Prudent's side ---- */
const waiting = (id: string) => and(eq(s.organisations.id, id), isNull(s.organisations.checkedAt), isNull(s.organisations.declinedAt));
export async function confirmBusiness(db: Db, v: Viewer, id: string) {
  assertPrudent(v);
  return db.transaction(async (tx) => {
    const [org] = await tx.select().from(s.organisations).where(waiting(id)).for("update");
    if (!org) throw new Refused("This business was already dealt with.");
    const [clash] = await tx.select({ id: s.organisations.id }).from(s.organisations).where(and(sql`lower(${s.organisations.name}) = lower(${org.name})`, isNotNull(s.organisations.checkedAt)));
    if (clash) throw new Refused(`${org.name} already has a confirmed profile.`);
    await tx.update(s.organisations).set({ checkedAt: new Date() }).where(eq(s.organisations.id, id));
    await note(tx, v.userId, "account.business_confirmed", `Confirmed ${org.name}`);
    return org.name;
  });
}
/** For a colleague who signed up instead of using an invitation. Gives them the existing business's records. */
export async function connectBusiness(db: Db, v: Viewer, id: string) {
  assertAdmin(v);
  return db.transaction(async (tx) => {
    const [org] = await tx.select().from(s.organisations).where(waiting(id)).for("update");
    if (!org) throw new Refused("This business was already dealt with.");
    const [real] = await tx.select().from(s.organisations).where(and(sql`lower(${s.organisations.name}) = lower(${org.name})`, isNotNull(s.organisations.checkedAt)));
    if (!real) throw new Refused("There is no confirmed business with that name.");
    if (real.kind !== org.kind) throw new Refused(`${real.name} is an ${real.kind}, but they signed up as an ${org.kind}. Decline this one instead.`);
    await tx.update(s.user).set({ orgId: real.id }).where(eq(s.user.orgId, id));
    await tx.update(s.accessLinks).set({ orgId: real.id }).where(and(eq(s.accessLinks.orgId, id), isNull(s.accessLinks.usedAt)));
    await tx.update(s.organisations).set({ declinedAt: new Date() }).where(eq(s.organisations.id, id));
    await note(tx, v.userId, "account.business_connected", `Connected ${org.contactName} to ${real.name}`);
    return real.name;
  });
}
export async function declineBusiness(db: Db, v: Viewer, id: string) {
  assertAdmin(v);
  return db.transaction(async (tx) => {
    const [org] = await tx.update(s.organisations).set({ declinedAt: new Date() }).where(waiting(id)).returning();
    if (!org) throw new Refused("This business was already dealt with.");
    const off = await tx.update(s.user).set({ disabledAt: new Date() }).where(eq(s.user.orgId, id)).returning({ id: s.user.id });
    for (const u of off) await tx.delete(s.session).where(eq(s.session.userId, u.id));
    await tx.delete(s.accessLinks).where(and(eq(s.accessLinks.orgId, id), isNull(s.accessLinks.usedAt)));
    await note(tx, v.userId, "account.business_declined", `Declined ${org.name}`);
    return org.name;
  });
}
