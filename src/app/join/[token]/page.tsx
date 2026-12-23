import Link from "next/link";
import { ActionForm, Field } from "@/components/form";
import { Logo } from "@/components/marks";
import { getDb } from "@/db";
import { acceptLink } from "@/server/actions";
import { MIN_PASSWORD, readLink } from "@/server/people";

export const metadata = { title: "Choose your password" };
export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, link = await readLink(getDb(), token);
  return (
    <main className="page mx-auto w-full max-w-lg px-5">
      <div className="brand" style={{ marginBottom: "1.25rem" }}><Logo />Prudent Monitoring</div>
      <div className="sheet">{link ? <>
        <h1>{link.purpose === "join" ? `Welcome, ${link.name}` : "Choose a new password"}</h1>
        <p className="soft" style={{ margin: ".7rem 0 1.4rem" }}>{link.purpose === "join" ? `You are joining ${link.org ?? "the Prudent team"} as ${link.email}.` : `For ${link.email}. You will be signed out on every other device.`}</p>
        <ActionForm action={acceptLink} submit={link.purpose === "join" ? "Create my account" : "Save new password"}>
          <input type="hidden" name="token" value={token} /><input type="hidden" name="username" autoComplete="username" value={link.email} readOnly />
          <Field label="Password" name="password" type="password" autoComplete="new-password" hint={`At least ${MIN_PASSWORD} characters. A few unrelated words work well.`} /><Field label="Password again" name="again" type="password" autoComplete="new-password" />
        </ActionForm></> : <><h1>This link no longer works</h1><p className="soft" style={{ margin: ".7rem 0 1.3rem" }}>It has expired or was already used. Ask your Prudent contact for a new one.</p><Link className="btn" href="/login">Go to sign in</Link></>}
      </div>
    </main>
  );
}
