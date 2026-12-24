"use server";
import { isAPIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { redirect, RedirectType } from "next/navigation";
import { ZodError } from "zod";
import { getDb, type Db } from "@/db";
import { mails } from "@/emails";
import { recordPrice, refreshMarket } from "@/market/refresh";
import { NotAllowed, Refused, type Viewer } from "./access";
import { auth, currentPerson, requireViewer } from "./auth";
import { isLockedDemo } from "./demo";
import { inRed, naira } from "@/lib/format";
import { insidePath } from "@/lib/paths";
import * as joining from "./joining";
import { mailReady, mustConfirm, sendMail, testSender, type Sent } from "./mail";
import * as people from "./people";
import * as svc from "./services";
import { siteUrl } from "./site";
import { tellAnswer, tellNewBusiness, tellOpened, tellRisks } from "./tell";

export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  done?: string;
  n?: number;
  /** A one-time link, shown once. */ link?: string;
  /** Something just created, so a form can select it. */ made?: { id: string; name: string };
};
type Outcome = Pick<FormState, "done" | "link" | "made"> & { to?: string };

/** Each problem goes beside its own field, and one line says how many there are. */
function marked(e: ZodError): FormState {
  const fields = Object.fromEntries(e.issues.map((i) => [i.path.join("."), i.message]).reverse());
  return { error: inRed(Object.keys(fields).length), fields, n: Date.now() };
}
/** Signs in, runs, and turns expected failures into words. Unexpected ones are logged, not shown. */
async function act(run: (db: Db, v: Viewer) => Promise<Outcome>): Promise<FormState> {
  const v = await requireViewer();
  let out: Outcome;
  try {
    out = await run(getDb(), v);
  } catch (e) {
    if (e instanceof ZodError) return marked(e);
    if (e instanceof Refused || e instanceof NotAllowed) return { error: e.message, n: Date.now() };
    console.error(e);
    return { error: "That did not save. Nothing was changed. Please try again.", n: Date.now() };
  }
  // Any change can raise a risk. Both parties are emailed about new ones once this page has answered.
  after(() => tellRisks(getDb()));
  revalidatePath("/", "layout");
  if (out.to) redirect(out.to);
  return { done: out.done ?? "Saved.", link: out.link, made: out.made, n: Date.now() };
}
const plain = (f: FormData) =>
  Object.fromEntries([...f.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")));
const s = (f: FormData, k: string) => String(f.get(k) ?? "");

const address = (h: Headers) => h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
/** Turns expected failures on the pages outside the dashboard into words. */
function explain(e: unknown): FormState {
  if (e instanceof ZodError) return marked(e);
  if (e instanceof Refused) return { error: e.message, n: Date.now() };
  console.error(e);
  return { error: "That did not save. Please try again.", n: Date.now() };
}
export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const email = s(f, "email").trim().toLowerCase(),
    h = await headers();
  try {
    const attempt = await people.startAttempt(getDb(), email, address(h));
    await auth().api.signInEmail({ headers: h, body: { email, password: s(f, "password") } });
    await attempt.succeeded();
  } catch (e) {
    if (e instanceof Refused) return { error: e.message, n: Date.now() };
    if (isAPIError(e)) return { error: "That email and password do not match an account.", n: Date.now() };
    console.error(e);
    return { error: "Sign-in is not working right now. Please try again shortly.", n: Date.now() };
  }
  // Replaces the sign-in page in the browser's history, so Back does not return to it.
  redirect(insidePath(f.get("to")), RedirectType.replace);
}
export async function signOut() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/login");
}
/** Signs out and stays on the page, for a link that was sent to somebody else. */
export async function signOutHere(): Promise<FormState> {
  await auth().api.signOut({ headers: await headers() });
  revalidatePath("/", "layout");
  return {};
}

/* ---- Accounts ---- */
const joinLink = (token: string) => `${siteUrl()}/join/${token}`,
  forgotLink = () => `${siteUrl()}/forgot`;
export const invitePerson = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const token = await people.invite(db, v, plain(f)),
      url = joinLink(token),
      { name, email: to, org, isAdmin } = (await people.readLink(db, token, "join"))!;
    const sent = await sendMail(mails.invite(to, { name, url, by: v.name, business: org, isAdmin }));
    return {
      link: url,
      done:
        sent === "sent"
          ? `Emailed to ${to}. You can also copy the link. It works once, for 3 days, and is not shown again.`
          : `Send this link to ${name} yourself. It works once, for 3 days, and is not shown again.`,
    };
  });
export const resetAccess = async (_: FormState, f: FormData) =>
  act(async (db, v) => ({
    link: joinLink(await people.resetLink(db, v, s(f, "id"))),
    done: "Send them this link to choose a new password. It works once, for 1 hour.",
  }));
export const cancelInvite = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await people.cancelInvite(db, v, s(f, "id"));
    return { done: "Invitation cancelled." };
  });
export const switchAccount = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const on = s(f, "on") === "1";
    await people.setEnabled(db, v, s(f, "id"), on);
    return { done: on ? "Account switched on." : "Account switched off and signed out everywhere." };
  });
export const signOutOthers = async () =>
  act(async (db, v) => {
    const now = await auth().api.getSession({ headers: await headers() });
    await people.endSessions(db, v.userId, now?.session.id);
    return { done: "Signed out everywhere else." };
  });
export const changePassword = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const now = await auth().api.getSession({ headers: await headers() });
    if (!now || isLockedDemo(now.user.email))
      throw new Refused("This is a shared demo account, so its password cannot be changed.");
    const next = people.newPassword.parse(plain(f));
    const attempt = await people.startAttempt(db, now.user.email, "change-password");
    try {
      await auth().api.changePassword({
        headers: await headers(),
        body: { currentPassword: s(f, "current"), newPassword: next.password },
      });
    } catch (e) {
      if (isAPIError(e)) throw new Refused("Your current password is not right.");
      throw e;
    }
    await people.endSessions(db, v.userId, now.session.id);
    await attempt.succeeded();
    await people.note(db, v.userId, "account.password_changed", `${v.name} changed their password`);
    after(() => sendMail(mails.changed(now.user.email, v.name, forgotLink())));
    return { done: "Password changed. Other devices are signed out." };
  });
export async function acceptLink(_: FormState, f: FormData): Promise<FormState> {
  let who: Awaited<ReturnType<typeof people.accept>>;
  try {
    who = await people.accept(getDb(), s(f, "token"), plain(f));
  } catch (e) {
    return explain(e);
  }
  const { email, name } = who;
  if (who.reset) after(() => sendMail(mails.changed(email, name, forgotLink())));
  await auth().api.signInEmail({ headers: await headers(), body: { email, password: s(f, "password") } });
  redirect("/");
}

/* ---- Email links ---- */
/** Null when there is nothing to send: no email here, or the address is already confirmed. */
async function mailVerification(userId: string): Promise<Sent | null> {
  if (!mailReady()) return null;
  const db = getDb(),
    l = await people.verification(db, userId);
  if (!l) return null;
  const sent = await sendMail(mails.verify(l.email, l.name, `${siteUrl()}/verify/${l.token}`));
  if (sent !== "sent") await people.notSent(db, userId, l.token, sent === "unreachable");
  return sent;
}
export async function forgotPassword(_: FormState, f: FormData): Promise<FormState> {
  if (!mailReady())
    return { error: "Email is not set up here yet. Ask your Prudent contact for a new password link.", n: Date.now() };
  const db = getDb(),
    email = s(f, "email").trim().toLowerCase();
  try {
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Refused("Enter the email you signed up with.");
    await people.limit(db, "forgot-from", address(await headers()), 10);
    await people.limit(db, "forgot-to", email, 3);
  } catch (e) {
    return explain(e);
  }
  // Looked up after the reply, so neither the words nor the timing show whether the account exists.
  after(async () => {
    const l = await people.forgot(db, email);
    if (l) await sendMail(mails.reset(l.email, l.name, joinLink(l.token)));
  });
  if (testSender())
    return {
      done: `If ${email} has an account, we have tried to send it a link. Email is in test mode here, so if nothing arrives, ask your Prudent contact for one.`,
      n: Date.now(),
    };
  return {
    done: `If ${email} has an account, a link is on its way. It works for 1 hour. Check your spam folder too.`,
    n: Date.now(),
  };
}
export async function confirmEmail(_: FormState, f: FormData): Promise<FormState> {
  try {
    await people.confirmEmail(getDb(), s(f, "token"));
  } catch (e) {
    return explain(e);
  }
  revalidatePath("/", "layout");
  redirect((await currentPerson()) ? "/welcome" : "/login?confirmed=1");
}
export async function resendVerification(): Promise<FormState> {
  const p = await currentPerson();
  if (!p) redirect("/login");
  try {
    await people.limit(getDb(), "verify-to", p.id, 3);
  } catch (e) {
    return explain(e);
  }
  const sent = await mailVerification(p.id);
  if (sent === "failed") return { error: "The email could not be sent. Please try again shortly.", n: Date.now() };
  revalidatePath("/welcome");
  if (sent !== "sent") redirect("/welcome");
  return { done: `Sent to ${p.email}.`, n: Date.now() };
}

/* ---- Signing up ---- */
export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  const h = await headers();
  let made: { id: string; email: string };
  try {
    made = await joining.signUp(getDb(), address(h), plain(f));
  } catch (e) {
    return explain(e);
  }
  // Waits for the email service, so the next page only says "sent" when it was.
  await Promise.all([
    mailVerification(made.id).catch((e) => console.error(e)),
    auth().api.signInEmail({ headers: h, body: { email: made.email, password: s(f, "password") } }),
  ]);
  redirect("/welcome");
}
async function settingUp(step: (db: Db, userId: string) => Promise<unknown>, to: string): Promise<FormState> {
  const p = await currentPerson();
  if (!p) redirect("/login");
  try {
    if (mustConfirm(p)) throw new Refused("Confirm your email first.");
    await step(getDb(), p.id);
  } catch (e) {
    return explain(e);
  }
  revalidatePath("/", "layout");
  redirect(to);
}
export const chooseSide = async (_: FormState, f: FormData) =>
  settingUp((db, id) => joining.chooseSide(db, id, plain(f)), "/welcome");
export const saveBusiness = async (_: FormState, f: FormData) =>
  settingUp(async (db, id) => {
    await joining.saveBusiness(db, id, plain(f));
    after(() => tellNewBusiness(db, id));
  }, "/welcome");
export const finishWelcome = async () => settingUp((db, id) => joining.finish(db, id), "/");
const answered = (answer: joining.Answer, done: string) => {
  after(() => tellAnswer(answer));
  return { done };
};
export const confirmBusiness = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const a = await joining.confirmBusiness(db, v, s(f, "id"), plain(f));
    return answered(a, `${a.business} is confirmed. You can use it in a transaction.`);
  });
export const connectBusiness = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const a = await joining.connectBusiness(db, v, s(f, "id"), plain(f));
    return answered(a, `Connected to ${a.business}.`);
  });
export const declineBusiness = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const a = await joining.declineBusiness(db, v, s(f, "id"), plain(f));
    return answered(a, `${a.business} was declined and its accounts switched off.`);
  });

export const createOrganisation = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const { id, name } = await svc.createOrganisation(db, v, plain(f));
    return { done: `${name} was added.`, made: { id, name } };
  });
export const createCommodity = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const { id, name } = await svc.createCommodity(db, v, plain(f));
    return { done: `${name} was added. Enter its prices by hand.`, made: { id, name } };
  });
export const updateOrganisation = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.updateOrganisation(db, v, s(f, "id"), plain(f));
    return { done: "Details saved." };
  });
const milestonesIn = (f: FormData) => {
  const due = f.getAll("milestoneDue"),
    id = f.getAll("milestoneId");
  return f
    .getAll("milestoneTitle")
    .map((title, i) => ({ id: id[i], title, dueOn: due[i] }))
    .filter((m) => m.title || m.dueOn);
};
export const createTransaction = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const { id } = await svc.createTransaction(db, v, { ...plain(f), milestones: milestonesIn(f) });
    after(() => tellOpened(db, id));
    return { to: `/transactions/${id}?opened=1` };
  });
export const changeAgreement = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.changeAgreement(db, v, s(f, "transactionId"), { ...plain(f), milestones: milestonesIn(f) });
    return { to: `/transactions/${s(f, "transactionId")}?tab=agreement&changed=1` };
  });
export const addInvestor = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const name = await svc.addInvestor(db, v, plain(f));
    after(() => tellOpened(db, s(f, "transactionId"), s(f, "investorId")));
    return { done: `${name} can see this transaction now.` };
  });
export const saveDraft = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const files = await Promise.all(
      f
        .getAll("files")
        .filter((x): x is File => x instanceof File && x.size > 0)
        .map(async (x) => ({ name: x.name, bytes: Buffer.from(await x.arrayBuffer()) })),
    );
    const transactionId = s(f, "transactionId");
    const id = await svc.saveDraft(
      db,
      v,
      { transactionId, reportId: s(f, "reportId") || undefined },
      { ...plain(f), milestoneIds: f.getAll("milestoneIds") },
      files,
    );
    if (f.get("verify")) await svc.verifyReport(db, v, id);
    return { to: `/transactions/${transactionId}/reports/${id}?saved=${f.get("verify") ? "verified" : "draft"}` };
  });
export const removeEvidence = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.removeEvidence(db, v, s(f, "id"));
    return { done: "File removed." };
  });
export const returnToDraft = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.returnToDraft(db, v, s(f, "id"));
    return { done: "Back to draft." };
  });
export const publishReport = async (_: FormState, f: FormData) =>
  act(async (db, v) => ({ to: `/transactions/${await svc.publishReport(db, v, s(f, "id"))}?published=1` }));
export const amendReport = async (_: FormState, f: FormData) =>
  act(async (db, v) => ({
    to: `/transactions/${s(f, "transactionId")}/reports/${await svc.amendReport(db, v, s(f, "id"), s(f, "reason"))}`,
  }));
export const recordRepayment = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    const { outstanding } = await svc.recordRepayment(db, v, plain(f));
    return {
      done: `Repayment recorded. ${outstanding ? `${naira(outstanding)} is still outstanding` : "Nothing is outstanding now"}.`,
    };
  });
export const endMandate = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.endMandate(db, v, s(f, "id"));
    return { done: "Access ended." };
  });
export const raiseAlert = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.raiseAlert(db, v, s(f, "transactionId"), plain(f));
    return { done: "Alert raised. Both parties can see it." };
  });
export const recommend = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.recommend(db, v, plain(f));
    return { done: "Recommendation shared with both parties." };
  });
export const resolveAlert = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await svc.resolveAlert(db, v, s(f, "id"));
    return { done: "Alert closed." };
  });
export const enterPrice = async (_: FormState, f: FormData) =>
  act(async (db, v) => {
    await recordPrice(db, v, plain(f));
    return { done: "Price saved." };
  });
export const refreshPrices = async () =>
  act(async (db, v) => {
    if (v.role !== "prudent") throw new NotAllowed("Only Prudent can refresh prices.");
    await refreshMarket(db);
    return { done: "Checked every source." };
  });
