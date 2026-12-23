import Link from "next/link";
import { ActionForm } from "@/components/form";
import { Logo } from "@/components/marks";
import { getDb } from "@/db";
import { confirmEmail } from "@/server/actions";
import { readLink } from "@/server/people";

export const metadata = { title: "Confirm your email" };
/** A button, not an automatic confirmation: mail scanners open links on their own. */
export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, link = await readLink(getDb(), token, "verify");
  return (
    <main className="page mx-auto w-full max-w-lg px-5">
      <div className="brand" style={{ marginBottom: "1.25rem" }}><Logo />Prudent Monitoring</div>
      <div className="sheet">{link ? <><h1>Is this your email?</h1><p className="soft" style={{ margin: ".7rem 0 1.4rem" }}>{link.email}</p><ActionForm action={confirmEmail} submit="Yes, confirm it"><input type="hidden" name="token" value={token} /></ActionForm></> : <><h1>This link no longer works</h1><p className="soft" style={{ margin: ".7rem 0 1.3rem" }}>It has expired or was already used. Sign in and we can send you a new one.</p><Link className="btn" href="/">Continue</Link></>}</div>
    </main>
  );
}
