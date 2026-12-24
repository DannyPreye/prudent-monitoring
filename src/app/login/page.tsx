import Link from "next/link";
import { redirect } from "next/navigation";
import { Door } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { Icon } from "@/components/icons";
import { signIn } from "@/server/actions";
import { currentPerson } from "@/server/auth";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  if (await currentPerson()) redirect("/");
  return (
    <Door title="Sign in" intro="See what was agreed, what has been counted, and what needs attention.">
      {(await searchParams).confirmed && <p role="status" className="say"><Icon name="check" size={18} className="mt-0.5" />Your email is confirmed. Sign in to carry on.</p>}
      <ActionForm action={signIn} submit="Sign in" inline wide>
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <p className="-mt-1"><Link className="link" href="/forgot">Forgot your password?</Link></p>
      </ActionForm>
      <p className="border-t border-line pt-5">New to Prudent? <Link className="link" href="/signup">Create an account</Link></p>
    </Door>
  );
}
