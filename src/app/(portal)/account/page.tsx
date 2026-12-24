import { headers } from "next/headers";
import { ActionForm, Field } from "@/components/form";
import { Icon } from "@/components/icons";
import { Card, Chip, Facts, Initials, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { when } from "@/lib/format";
import { changePassword, signOut, signOutOthers } from "@/server/actions";
import { auth, requireViewer } from "@/server/auth";
import { isLockedDemo } from "@/server/demo";
import { listSessions } from "@/server/people";
import { getOwnBusiness } from "@/server/queries";

export const metadata = { title: "Your account" };
const SIDE = { prudent: "Prudent team", investor: "Investor", investee: "Investee" };
const device = (ua: string | null) => {
  if (!ua) return "Unknown device";
  const app = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrom(e|ium)\/|HeadlessChrome/.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "A browser";
  const os = /iPhone|iPad/.test(ua)
    ? "iPhone or iPad"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS/.test(ua)
          ? "Mac"
          : /Linux/.test(ua)
            ? "Linux"
            : "an unknown device";
  return `${app} on ${os}`;
};

export default async function Account() {
  const v = await requireViewer(),
    now = (await auth().api.getSession({ headers: await headers() }))!,
    demo = isLockedDemo(now.user.email);
  const [all, org] = await Promise.all([listSessions(getDb(), v.userId), getOwnBusiness(getDb(), v)]);
  // Reviewers share the demo accounts, so they do not see each other's sign-ins.
  const sessions = all.filter((x) => !demo || x.id === now.session.id);
  return (
    <>
      <PageHead
        title="Your account"
        lead={<Initials name={v.name} size={56} />}
        sub={now.user.email}
        actions={
          <form action={signOut}>
            <button className="btn second">
              <Icon name="leave" size={18} />
              Sign out
            </button>
          </form>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title="Change your password">
          {demo ? (
            <p className="text-soft">This is a shared demo account, so its password cannot be changed.</p>
          ) : (
            <ActionForm action={changePassword} submit="Change password" reset>
              <Field label="Current password" name="current" type="password" autoComplete="current-password" />
              <Field label="New password" name="password" type="password" autoComplete="new-password" meter />
              <Field label="Confirm new password" name="again" type="password" autoComplete="new-password" />
            </ActionForm>
          )}
        </Card>
        <div className="grid gap-5">
          <Card title="About you">
            <Facts
              items={[
                ["Name", v.name],
                ["Signed in as", SIDE[v.role]],
                !!org && ["Business", org.name],
                !!v.isAdmin && ["Admin", "Yes"],
              ]}
            />
          </Card>
          <Card title="Where you are signed in">
            <ul className="rows">
              {sessions.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div>
                    <b>{device(x.userAgent)}</b>
                    <p className="meta">Signed in {when(x.createdAt)}</p>
                  </div>
                  {x.id === now.session.id && <Chip tone="good">This device</Chip>}
                </li>
              ))}
            </ul>
            {sessions.length > 1 && !demo && (
              <div className="mt-5">
                <ActionForm action={signOutOthers} submit="Sign out everywhere else" look="second small" />
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
