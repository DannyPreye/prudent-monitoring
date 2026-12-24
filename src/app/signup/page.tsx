import Link from "next/link";
import { Door } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { signUp } from "@/server/actions";
import { onlySignedOut } from "@/server/auth";

export const metadata = { title: "Create an account" };

export default async function SignUp() {
  await onlySignedOut();
  return (
    <Door title="Create your account" intro="For investors and the businesses they finance.">
      <ActionForm action={signUp} submit="Create account" inline wide>
        <Field label="Your name" name="name" autoComplete="name" />
        <Field label="Work email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="new-password" meter />
        <Field label="Confirm password" name="again" type="password" autoComplete="new-password" />
      </ActionForm>
      <div className="grid gap-2 border-t border-line pt-5">
        <p>
          Already have an account?{" "}
          <Link className="link" href="/login">
            Sign in
          </Link>
        </p>
        <p className="meta">
          If Prudent sent you an invitation link, open that instead. It connects you to your business.
        </p>
      </div>
    </Door>
  );
}
