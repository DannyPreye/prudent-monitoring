import { redirect } from "next/navigation";
import { ActionForm, Field } from "@/components/form";
import { DemoPicker } from "@/components/demo-picker";
import { Logo } from "@/components/marks";
import { signIn } from "@/server/actions";
import { currentViewer } from "@/server/auth";
import { demoAccounts } from "@/server/demo";

export const metadata = { title: "Sign in" };
export default async function Login() {
  if (await currentViewer()) redirect("/");
  return (
    <main className="door">
      <section className="pitch">
        <div className="brand"><Logo />Prudent Monitoring</div>
        <div className="grid gap-5">
          <h1>We count what was financed, and show you what is missing.</h1>
          <div>
            <div className="bar" aria-hidden><i className="solid" style={{ width: "80%" }} /><i className="gap" style={{ width: "20%" }} /></div>
            <div className="between small" style={{ marginTop: ".6rem" }}><span>80 tonnes counted</span><span>20 tonnes missing</span></div>
          </div>
          <p>Every bar in Prudent works like this one. The box is what was agreed. Solid is what our team has verified. Hatching is the gap.</p>
        </div>
        <p className="small">This demonstration uses fictional businesses.</p>
      </section>
      <section className="in">
        <div className="stack" style={{ maxWidth: 420, width: "100%" }}>
          <h2>Sign in</h2>
          <ActionForm action={signIn} submit="Sign in">
            <Field label="Email" name="email" type="email" autoComplete="username" />
            <Field label="Password" name="password" type="password" autoComplete="current-password" />
          </ActionForm>
          <p className="small soft">Forgotten your password? Ask your Prudent contact for a new link.</p>
          {process.env.SHOW_DEMO_LOGINS === "1" && <DemoPicker accounts={demoAccounts.map(({ email, label, note }) => ({ email, label, note }))} />}
        </div>
      </section>
    </main>
  );
}
