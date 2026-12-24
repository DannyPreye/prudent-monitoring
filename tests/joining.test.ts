import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as s from "@/db/schema";
import type { Viewer } from "@/server/access";
import * as joining from "@/server/joining";
import * as people from "@/server/people";
import { listOrganisations, listTransactions } from "@/server/read";
import * as svc from "@/server/services";
import { world } from "./helpers";

const password = "copper lantern river",
  again = password,
  called = { note: "Called the number in the register" };
let w: Awaited<ReturnType<typeof world>>;
beforeEach(async () => {
  w = await world();
  vi.setSystemTime(new Date("2026-12-23T12:00:00Z"));
});
const who = async (id: string) => (await w.db.select().from(s.user).where(eq(s.user.id, id)))[0];
const signUp = (extra = {}, from = "1.1.1.1") =>
  joining.signUp(w.db, from, { name: "Bola Ade", email: "bola@example.com", password, again, ...extra });
const business = async (side: string, name = "Bola Farms", email = "bola@example.com") => {
  const { id } = await signUp({ email });
  await joining.chooseSide(w.db, id, { side });
  await joining.saveBusiness(w.db, id, { business: name, sector: "Sesame", location: "Kano" });
  return who(id);
};

describe("signing up", () => {
  it("ignores any role, business or admin flag sent with the form", async () => {
    const { id } = await signUp({
      role: "prudent",
      orgId: w.a.orgId,
      isAdmin: true,
      onboardedAt: "2026-01-01",
      emailVerified: true,
    });
    expect(await who(id)).toMatchObject({
      role: null,
      orgId: null,
      isAdmin: false,
      onboardedAt: null,
      emailVerified: false,
    });
  });
  it("refuses a used email, a weak password and too many tries", async () => {
    await signUp();
    await expect(signUp({ email: "BOLA@example.com" })).rejects.toThrow("already has an account");
    await expect(signUp({ email: "x@example.com", password: "short" })).rejects.toThrow("at least 12");
    await expect(signUp({ email: "x@example.com", again: "something else here" })).rejects.toThrow("do not match");
    await expect(signUp({ email: "x@example.com", again: undefined })).rejects.toThrow("again");
    await expect(
      signUp({ email: "x@example.com", password: "Bola Ade 2026!", again: "Bola Ade 2026!" }),
    ).rejects.toThrow("your own name");
    for (let i = 0; i < 10; i++) await signUp({ email: `n${i}@example.com` }, "9.9.9.9");
    await expect(signUp({ email: "last@example.com" }, "9.9.9.9")).rejects.toThrow("Too many");
  });
  it("cannot choose Prudent, skip a step or do a step twice", async () => {
    const { id } = await signUp();
    await expect(joining.chooseSide(w.db, id, { side: "prudent" })).rejects.toThrow("Choose the one");
    await expect(
      joining.saveBusiness(w.db, id, { business: "Bola Farms", sector: "Sesame", location: "Kano" }),
    ).rejects.toThrow("Choose what you do");
    await expect(joining.finish(w.db, id)).rejects.toThrow("Add your business");
    await joining.chooseSide(w.db, id, { side: "investee" });
    await joining.saveBusiness(w.db, id, { business: "Bola Farms", sector: "Sesame", location: "Kano" });
    await expect(joining.chooseSide(w.db, id, { side: "investor" })).rejects.toThrow("already set up");
    await joining.finish(w.db, id);
    expect((await who(id)).onboardedAt).not.toBeNull();
  });
  it("typing an existing business name gives no access to it, and Prudent cannot confirm the copy", async () => {
    const u = await business("investor", "investor a");
    const v: Viewer = { userId: u.id, name: u.name, role: "investor", orgId: u.orgId };
    expect(u.orgId).not.toBe(w.a.orgId);
    expect(await listTransactions(w.db, v)).toHaveLength(0);
    await expect(joining.confirmBusiness(w.db, w.desk, u.orgId!, called)).rejects.toThrow(
      "already has a confirmed profile",
    );
  });
});
describe("checking a new business", () => {
  const deal = async (investorId: string) => {
    const [c] = await w.db.select().from(s.commodities);
    return svc.createTransaction(w.db, w.desk, {
      title: "T",
      ownerId: w.alpha.orgId,
      investorId,
      contractRef: "C",
      principal: 1_000_000,
      commodityId: c.id,
      activity: "Buy and sell",
      startsOn: "2026-12-01",
      endsOn: "2027-02-01",
      expectedTonnes: 10,
      milestones: [{ title: "M", dueOn: "2027-01-01" }],
    });
  };
  it("blocks transactions until Prudent confirms", async () => {
    const u = await business("investor");
    await expect(deal(u.orgId!)).rejects.toThrow("Check the new business");
    await joining.confirmBusiness(w.db, w.desk, u.orgId!, called);
    await deal(u.orgId!);
  });
  it("declining switches the account off for good", async () => {
    const u = await business("investee");
    await w.db.insert(s.session).values({ id: "x", token: "x", userId: u.id, expiresAt: new Date("2027-01-01") });
    await joining.declineBusiness(w.db, w.desk, u.orgId!, called);
    expect((await who(u.id)).disabledAt).not.toBeNull();
    expect(await people.listSessions(w.db, u.id)).toHaveLength(0);
    expect((await listOrganisations(w.db)).some((o) => o.id === u.orgId)).toBe(false);
    await expect(people.setEnabled(w.db, w.desk, u.id, true)).rejects.toThrow("declined");
  });
  it("an admin can connect a colleague to the existing business", async () => {
    const u = await business("investor", "INVESTOR A");
    await expect(joining.connectBusiness(w.db, { ...w.desk, isAdmin: false }, u.orgId!, called)).rejects.toThrow(
      "Only a Prudent admin",
    );
    await joining.connectBusiness(w.db, w.desk, u.orgId!, called);
    expect((await who(u.id)).orgId).toBe(w.a.orgId);
    expect((await listOrganisations(w.db)).filter((o) => /investor a/i.test(o.name))).toHaveLength(1);
    const wrong = await business("investee", "Investor B", "c@example.com");
    await expect(joining.connectBusiness(w.db, w.desk, wrong.orgId!, called)).rejects.toThrow("is an investor");
    const fresh = await business("investee", "New Co", "d@example.com");
    await expect(joining.connectBusiness(w.db, w.desk, fresh.orgId!, called)).rejects.toThrow("no confirmed business");
  });
  it("keeps who checked it, how and when", async () => {
    const u = await business("investee");
    await expect(joining.confirmBusiness(w.db, w.desk, u.orgId!, { note: "ok" })).rejects.toThrow(
      "Say how you checked",
    );
    await joining.confirmBusiness(w.db, w.desk, u.orgId!, called);
    const org = (await listOrganisations(w.db)).find((o) => o.id === u.orgId)!;
    expect(org).toMatchObject({ checkedByName: w.desk.name, checkNote: called.note, checkedAt: expect.any(Date) });
    const history = (await people.listPeople(w.db, w.desk)).history.map((h) => h.summary);
    expect(history[0]).toBe(`Confirmed Bola Farms: ${called.note}`);
    await expect(joining.declineBusiness(w.db, w.desk, u.orgId!, called)).rejects.toThrow("already dealt with");
  });
  it("is Prudent's job only", async () => {
    const u = await business("investee");
    await expect(joining.confirmBusiness(w.db, w.a, u.orgId!, called)).rejects.toThrow("Only Prudent");
    await expect(joining.declineBusiness(w.db, { ...w.desk, isAdmin: false }, u.orgId!, called)).rejects.toThrow(
      "Only a Prudent admin",
    );
  });
});
describe("email links", () => {
  it("forgot: sends nothing for unknown, switched-off or shared demo accounts", async () => {
    const { id } = await signUp();
    expect(await people.forgot(w.db, "nobody@example.com")).toBeNull();
    expect(await people.forgot(w.db, "desk@prudent.example")).toBeNull();
    expect(await people.forgot(w.db, "bola@example.com")).not.toBeNull();
    await people.setEnabled(w.db, w.desk, id, false);
    expect(await people.forgot(w.db, "bola@example.com")).toBeNull();
  });
  it("forgot: works once, for an hour, and only the newest link", async () => {
    const { id } = await signUp();
    const one = (await people.forgot(w.db, "bola@example.com"))!,
      two = (await people.forgot(w.db, "bola@example.com"))!;
    await expect(people.accept(w.db, one.token, { password, again })).rejects.toThrow("expired");
    await people.accept(w.db, two.token, { password, again });
    await expect(people.accept(w.db, two.token, { password, again })).rejects.toThrow("expired");
    expect((await who(id)).emailVerified).toBe(true);
    const three = (await people.forgot(w.db, "bola@example.com"))!;
    vi.setSystemTime(new Date("2026-12-23T13:00:01Z"));
    await expect(people.accept(w.db, three.token, { password, again })).rejects.toThrow("expired");
  });
  it("a confirmation link cannot set a password, and a password link cannot confirm", async () => {
    const { id } = await signUp(),
      v = (await people.verification(w.db, id))!,
      r = (await people.forgot(w.db, "bola@example.com"))!;
    await expect(people.accept(w.db, v.token, { password, again })).rejects.toThrow("expired");
    await expect(people.confirmEmail(w.db, r.token)).rejects.toThrow("expired");
    await people.confirmEmail(w.db, v.token);
    expect((await who(id)).emailVerified).toBe(true);
    expect(await people.verification(w.db, id)).toBeNull();
  });
  it("drops the link when its email never left, and remembers who cannot be reached", async () => {
    const { id } = await signUp(),
      first = (await people.verification(w.db, id))!;
    expect(await people.linkWaiting(w.db, id)).toBe(true);
    await people.notSent(w.db, id, first.token, false);
    expect(await people.linkWaiting(w.db, id)).toBe(false);
    expect((await who(id)).emailRefusedAt).toBeNull();
    await expect(people.confirmEmail(w.db, first.token)).rejects.toThrow("expired");
    await people.notSent(w.db, id, (await people.verification(w.db, id))!.token, true);
    expect(await who(id)).toMatchObject({ emailVerified: false, emailRefusedAt: expect.any(Date) });
  });
});
