import { headers } from "next/headers";
import { ActionForm, Field } from "@/components/form";
import { getDb } from "@/db";
import { when } from "@/lib/format";
import { changePassword, signOutOthers } from "@/server/actions";
import { auth, requireViewer } from "@/server/auth";
import { isLockedDemo } from "@/server/demo";
import { listSessions, MIN_PASSWORD } from "@/server/people";

export const metadata = { title: "Your account" };
const device = (ua: string | null) => {
  if (!ua) return "Unknown device";
  const app = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrom(e|ium)\/|HeadlessChrome/.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /iPhone|iPad/.test(ua) ? "iPhone or iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "an unknown device";
  return `${app} on ${os}`;
};
export default async function Account() {
  const v = await requireViewer(), now = (await auth().api.getSession({ headers: await headers() }))!, demo = isLockedDemo(now.user.email);
  // Reviewers share the demo accounts, so they do not see each other's sign-ins.
  const sessions = (await listSessions(getDb(), v.userId)).filter((x) => !demo || x.id === now.session.id);
  return (
    <>
      <div className="head"><div><h1>Your account</h1><p>{v.name}, {now.user.email}</p></div></div>
      <div className="split">
        <section className="sheet"><h2>Change your password</h2>{demo ? <p className="empty">This is a shared demo account, so its password cannot be changed.</p> : <ActionForm action={changePassword} submit="Change password" reset><Field label="Current password" name="current" type="password" autoComplete="current-password" /><Field label="New password" name="password" type="password" autoComplete="new-password" hint={`At least ${MIN_PASSWORD} characters`} /><Field label="New password again" name="again" type="password" autoComplete="new-password" /></ActionForm>}</section>
        <section className="sheet"><h2>Where you are signed in</h2><div className="rows">{sessions.map((x) => <div key={x.id}><b>{device(x.userAgent)}</b><p className="small soft">{x.id === now.session.id ? "This device" : `Signed in ${when(x.createdAt)}`}</p></div>)}</div>{sessions.length > 1 && !demo && <div style={{ marginTop: "1.25rem" }}><ActionForm action={signOutOthers} submit="Sign out everywhere else" quiet slim /></div>}</section>
      </div>
    </>
  );
}
