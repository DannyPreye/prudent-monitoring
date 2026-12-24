import { verifyPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as s from "@/db/schema";
import * as people from "@/server/people";
import { world } from "./helpers";

const good = { password: "copper lantern river", again: "copper lantern river" };
let w: Awaited<ReturnType<typeof world>>;
beforeEach(async () => {
  w = await world();
  vi.setSystemTime(new Date("2026-12-23T12:00:00Z"));
});
const userBy = async (email: string) => (await w.db.select().from(s.user).where(eq(s.user.email, email)))[0];
const join = async (email: string, orgId: string | null, isAdmin = "") => {
  await people.accept(
    w.db,
    await people.invite(w.db, w.desk, { name: "New Person", email, orgId: orgId ?? "prudent", isAdmin }),
    good,
  );
  return userBy(email);
};
const signedIn = (userId: string) =>
  w.db
    .insert(s.session)
    .values({ id: crypto.randomUUID(), token: crypto.randomUUID(), userId, expiresAt: new Date("2027-01-01") });

describe("joining", () => {
  it("takes role and business from the invitation, never from the form", async () => {
    const token = await people.invite(w.db, w.desk, {
      name: "Ada",
      email: " Ada@Example.com ",
      orgId: w.a.orgId,
      isAdmin: "1",
    });
    await people.accept(w.db, token, { ...good, role: "prudent", isAdmin: "1", orgId: "" });
    expect(await userBy("ada@example.com")).toMatchObject({ role: "investor", orgId: w.a.orgId, isAdmin: false });
  });
  it("never falls back to Prudent when no place is chosen", async () => {
    for (const orgId of ["", undefined, "nonsense"])
      await expect(people.invite(w.db, w.desk, { name: "A", email: "a@example.com", orgId })).rejects.toThrow(
        "Choose where they belong.",
      );
    expect(await w.db.select().from(s.accessLinks)).toHaveLength(0);
  });
  it("stores only a hash of the link, and a hashed password", async () => {
    const token = await people.invite(w.db, w.desk, { name: "Ada", email: "ada@example.com", orgId: "prudent" });
    expect(JSON.stringify(await w.db.select().from(s.accessLinks))).not.toContain(token);
    await people.accept(w.db, token, good);
    const u = await userBy("ada@example.com"),
      [a] = await w.db.select().from(s.account).where(eq(s.account.userId, u.id));
    expect(a.password).not.toContain("copper");
    expect(await verifyPassword({ hash: a.password!, password: good.password })).toBe(true);
  });
  it("works once, expires, and is replaced by a newer one", async () => {
    const first = await people.invite(w.db, w.desk, { name: "A", email: "a@example.com", orgId: "prudent" }),
      second = await people.invite(w.db, w.desk, { name: "A", email: "a@example.com", orgId: "prudent" });
    await expect(people.accept(w.db, first, good)).rejects.toThrow("expired");
    await people.accept(w.db, second, good);
    await expect(people.accept(w.db, second, good)).rejects.toThrow("already used");
    const third = await people.invite(w.db, w.desk, { name: "B", email: "b@example.com", orgId: "prudent" });
    vi.setSystemTime(new Date("2026-12-26T12:00:01Z"));
    expect(await people.readLink(w.db, third)).toBeNull();
    await expect(people.accept(w.db, third, good)).rejects.toThrow("expired");
  });
  it("refuses weak or mismatched passwords without using up the link", async () => {
    const t = await people.invite(w.db, w.desk, { name: "A", email: "a@example.com", orgId: "prudent" });
    for (const bad of [
      { password: "short", again: "short" },
      { password: "aaaaaaaaaaaaaa", again: "aaaaaaaaaaaaaa" },
      { ...good, again: "different words" },
    ])
      await expect(people.accept(w.db, t, bad)).rejects.toThrow();
    expect(await people.readLink(w.db, t)).not.toBeNull();
  });
});
describe("managing accounts", () => {
  it("is for admins only", async () => {
    const staff = await join("staff@example.com", null);
    const plain = { userId: staff.id, name: staff.name, role: "prudent" as const, orgId: null, isAdmin: false };
    for (const v of [plain, w.a, w.alpha, { ...w.a, isAdmin: true }])
      for (const job of [
        () => people.invite(w.db, v, {}),
        () => people.resetLink(w.db, v, w.desk.userId),
        () => people.setEnabled(w.db, v, w.desk.userId, false),
        () => people.cancelInvite(w.db, v, "x"),
        () => people.listPeople(w.db, v),
      ])
        await expect(job()).rejects.toThrow("Only a Prudent admin");
  });
  it("switching off ends sessions and links, and nobody can switch off themselves", async () => {
    const u = await join("ada@example.com", w.a.orgId);
    await signedIn(u.id);
    const link = await people.resetLink(w.db, w.desk, u.id);
    await people.setEnabled(w.db, w.desk, u.id, false);
    expect(await people.listSessions(w.db, u.id)).toHaveLength(0);
    expect(await people.readLink(w.db, link)).toBeNull();
    await expect(people.resetLink(w.db, w.desk, u.id)).rejects.toThrow("Switch the account on");
    await expect(people.setEnabled(w.db, w.desk, w.desk.userId, false)).rejects.toThrow("your own account");
  });
  it("a reset replaces the password and signs out every device", async () => {
    const u = await join("ada@example.com", w.a.orgId);
    await signedIn(u.id);
    const next = "window basket orange";
    await people.accept(w.db, await people.resetLink(w.db, w.desk, u.id), { password: next, again: next });
    const [a] = await w.db.select().from(s.account).where(eq(s.account.userId, u.id));
    expect(await verifyPassword({ hash: a.password!, password: next })).toBe(true);
    expect(await people.listSessions(w.db, u.id)).toHaveLength(0);
  });
});
describe("guessing passwords", () => {
  it("stops the sixth try, leaves other people alone, and frees up after 15 minutes", async () => {
    for (let i = 0; i < 5; i++) await people.startAttempt(w.db, "x@example.com", "1.1.1.1");
    await expect(people.startAttempt(w.db, "x@example.com", "1.1.1.1")).rejects.toThrow("Too many attempts");
    await people.startAttempt(w.db, "y@example.com", "2.2.2.2");
    await people.startAttempt(w.db, "x@example.com", "2.2.2.2");
    vi.setSystemTime(new Date("2026-12-23T12:16:00Z"));
    await people.startAttempt(w.db, "x@example.com", "1.1.1.1");
  });
  it("a correct password clears the count", async () => {
    for (let i = 0; i < 12; i++) await (await people.startAttempt(w.db, "x@example.com", "1.1.1.1")).succeeded();
    expect(await w.db.select().from(s.signInAttempts)).toHaveLength(0);
  });
});
