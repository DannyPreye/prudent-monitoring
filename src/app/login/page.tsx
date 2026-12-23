import Link from "next/link";
import { redirect } from "next/navigation";
import { Door } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { signIn } from "@/server/actions";
import { currentPerson } from "@/server/auth";

export const metadata = { title: "Sign in" };
export default async function Login() {
  if (await currentPerson()) redirect("/");
  return (
    <Door>
      <h2>Sign in</h2>
      <ActionForm action={signIn} submit="Sign in">
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
      <p><Link className="link" href="/forgot">Forgot your password?</Link></p>
      <p>New to Prudent? <Link className="link" href="/signup">Create an account</Link></p>
      
    </Door>
  );
}
