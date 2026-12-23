"use server";
import { isAPIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { getDb, type Db } from "@/db";
import { recordPrice, refreshMarket } from "@/market/refresh";
import { NotAllowed, Refused, type Viewer } from "./access";
import { auth, currentViewer } from "./auth";
import { demoAccounts } from "./demo";
import * as svc from "./services";

export type FormState = { error?: string; fields?: Record<string, string>; done?: string; n?: number };
type Outcome = { done?: string; to?: string };

/** Signs in, runs, and turns expected failures into words. Unexpected ones are logged, not shown. */
async function act(run: (db: Db, v: Viewer) => Promise<Outcome>): Promise<FormState> {
  const v = await currentViewer();
  if (!v) redirect("/login");
  let out: Outcome;
  try { out = await run(getDb(), v); } catch (e) {
    if (e instanceof ZodError) {
      const fields = Object.fromEntries(e.issues.map((i) => [i.path.join("."), i.message]).reverse());
      return { error: e.issues[0].message, fields, n: Date.now() };
    }
    if (e instanceof Refused || e instanceof NotAllowed) return { error: e.message, n: Date.now() };
    console.error(e);
    return { error: "That did not save. Nothing was changed. Please try again.", n: Date.now() };
  }
  revalidatePath("/", "layout");
  if (out.to) redirect(out.to);
  return { done: out.done ?? "Saved.", n: Date.now() };
}
const plain = (f: FormData) => Object.fromEntries([...f.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")));
const s = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const demo = demoAccounts.find((a) => a.email === s(f, "demo"));
  if (demo && process.env.SHOW_DEMO_LOGINS !== "1") return { error: "Demo sign-in is switched off." };
  try {
    await auth().api.signInEmail({ headers: await headers(), body: { email: demo?.email ?? s(f, "email").trim(), password: demo ? process.env.DEMO_PASSWORD ?? "" : s(f, "password") } });
  } catch (e) {
    if (isAPIError(e)) return { error: "That email and password do not match an account.", n: Date.now() };
    console.error(e);
    return { error: "Sign-in is not working right now. Please try again shortly.", n: Date.now() };
  }
  redirect("/");
}
export async function signOut() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/login");
}

export const createOrganisation = async (_: FormState, f: FormData) => act(async (db, v) => ({ done: `${(await svc.createOrganisation(db, v, plain(f))).name} now has a profile.` }));
export const updateOrganisation = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.updateOrganisation(db, v, s(f, "id"), plain(f)); return { done: "Profile updated." }; });
export const createTransaction = async (_: FormState, f: FormData) => act(async (db, v) => {
  const due = f.getAll("milestoneDue");
  const milestones = f.getAll("milestoneTitle").map((title, i) => ({ title, dueOn: due[i] })).filter((m) => m.title || m.dueOn);
  return { to: `/transactions/${(await svc.createTransaction(db, v, { ...plain(f), milestones })).id}` };
});
export const saveDraft = async (_: FormState, f: FormData) => act(async (db, v) => {
  const files = await Promise.all(f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0).map(async (x) => ({ name: x.name, bytes: Buffer.from(await x.arrayBuffer()) })));
  const transactionId = s(f, "transactionId");
  const id = await svc.saveDraft(db, v, { transactionId, reportId: s(f, "reportId") || undefined }, { ...plain(f), milestoneIds: f.getAll("milestoneIds") }, files);
  return { to: `/transactions/${transactionId}/reports/${id}` };
});
export const removeEvidence = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.removeEvidence(db, v, s(f, "id")); return { done: "File removed." }; });
export const verifyReport = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.verifyReport(db, v, s(f, "id")); return { done: "Verified. Clients still cannot see it." }; });
export const returnToDraft = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.returnToDraft(db, v, s(f, "id")); return { done: "Back to draft." }; });
export const publishReport = async (_: FormState, f: FormData) => act(async (db, v) => ({ to: `/transactions/${await svc.publishReport(db, v, s(f, "id"))}?published=1` }));
export const amendReport = async (_: FormState, f: FormData) => act(async (db, v) => ({ to: `/transactions/${s(f, "transactionId")}/reports/${await svc.amendReport(db, v, s(f, "id"), s(f, "reason"))}` }));
export const recordRepayment = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.recordRepayment(db, v, plain(f)); return { done: "Repayment recorded. Exposure is updated for everyone." }; });
export const endMandate = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.endMandate(db, v, s(f, "id")); return { done: "Access ended." }; });
export const raiseAlert = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.raiseAlert(db, v, s(f, "transactionId"), plain(f)); return { done: "Alert raised. Both parties can see it." }; });
export const recommend = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.recommend(db, v, plain(f)); return { done: "Recommendation shared with both parties." }; });
export const resolveAlert = async (_: FormState, f: FormData) => act(async (db, v) => { await svc.resolveAlert(db, v, s(f, "id")); return { done: "Alert closed." }; });
export const enterPrice = async (_: FormState, f: FormData) => act(async (db, v) => { await recordPrice(db, v, plain(f)); return { done: "Price saved." }; });
export const refreshPrices = async (_: FormState, _f: FormData) => act(async (db, v) => {
  if (v.role !== "prudent") throw new NotAllowed("Only Prudent can refresh prices.");
  await refreshMarket(db); return { done: "Checked every source." };
});
