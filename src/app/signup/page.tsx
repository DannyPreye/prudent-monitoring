import Link from "next/link";
import { redirect } from "next/navigation";
import { Door } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { signUp } from "@/server/actions";
import { currentPerson } from "@/server/auth";
import { MIN_PASSWORD } from "@/server/people";

export const metadata = { title: "Create an account" };
export default async function SignUp() {
  if (await currentPerson()) redirect("/");
  return (
    <Door>
      <div><h2>Create your account</h2><p className="soft" style={{ marginTop: ".4rem" }}>For investors and the businesses they finance.</p></div>
      <ActionForm action={signUp} submit="Create account">
        <Field label="Your name" name="name" autoComplete="name" />
        <Field label="Work email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint={`At least ${MIN_PASSWORD} characters. A few unrelated words work well.`} />
      </ActionForm>
      <p>Already have an account? <Link className="link" href="/login">Sign in</Link></p>
      <p className="small soft">If Prudent sent you an invitation link, open that instead. It connects you to your business.</p>
    </Door>
  );
}
