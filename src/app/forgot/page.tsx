import Link from "next/link";
import { redirect } from "next/navigation";
import { Door } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { forgotPassword } from "@/server/actions";
import { currentPerson } from "@/server/auth";

export const metadata = { title: "Forgot your password?" };
export default async function Forgot() {
  if (await currentPerson()) redirect("/");
  return (
    <Door>
      <div><h2>Forgot your password?</h2><p className="soft" style={{ marginTop: ".4rem" }}>Enter your email and we will send you a link to choose a new one.</p></div>
      <ActionForm action={forgotPassword} submit="Send me a link"><Field label="Email" name="email" type="email" autoComplete="username" /></ActionForm>
      <p><Link className="link" href="/login">Back to sign in</Link></p>
    </Door>
  );
}
