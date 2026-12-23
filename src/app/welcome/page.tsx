import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field } from "@/components/form";
import { Key, Logo, Measure } from "@/components/marks";
import { getDb } from "@/db";
import { chooseSide, finishWelcome, resendVerification, saveBusiness, signOut } from "@/server/actions";
import { currentPerson } from "@/server/auth";
import { mustConfirm } from "@/server/mail";
import { linkWaiting } from "@/server/people";

export const metadata = { title: "Welcome" };
const STEPS = ["Confirm your email", "What you do", "Your business", "How to read Prudent"];
/** The step comes from what has been saved, so people always return to where they stopped. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
  const p = await currentPerson();
  if (!p) redirect("/login");
  if (p.role && p.onboardedAt) redirect("/");
  const step = mustConfirm(p) ? 0 : p.role ? 3 : p.joiningAs && !(await searchParams).change ? 2 : 1, finances = p.joiningAs === "investor";
  const sent = step > 0 || (await linkWaiting(getDb(), p.id));
  return (
    <>
      <header className="top"><div className="top-in container mx-auto px-5"><span className="brand"><Logo />Prudent</span><div className="who" style={{ marginLeft: "auto" }}><span>{p.name}</span><form action={signOut}><button>Sign out</button></form></div></div></header>
      <main className="page container mx-auto px-5">
        <div className="head"><div><p className="small">Step {step + 1} of {STEPS.length}</p>
          <h1>{[sent ? "Check your inbox" : "Confirm your email", "What brings you to Prudent?", "Tell us about your business", "One picture to know"][step]}</h1>
          <p>{[sent ? `We sent a link to ${p.email}.` : `There is no working link for ${p.email} right now.`, "This decides what your dashboard shows.", "Prudent uses this to confirm who you are.", "Every figure in your dashboard is drawn this way."][step]}</p></div></div>
        <div className="split">
          <section className="sheet">
            {step === 0 && <><p style={{ marginBottom: "1.25rem" }}>{sent ? "Open the link in that email to carry on. It works for 24 hours. If it is not there after a minute, check your spam folder." : "Either the email could not be sent or its link has expired. Your account is safe. Send a new link to carry on."}</p><ActionForm key="resend" action={resendVerification} submit={sent ? "Send it again" : "Send a new link"} quiet={sent} /><p className="small soft" style={{ marginTop: "1.25rem" }}>Wrong address? Sign out, then create an account with the right one.</p></>}
            {step === 1 && <ActionForm key="side" action={chooseSide} submit="Continue"><fieldset aria-label="What you do" style={{ border: 0, padding: 0 }}><div className="grid2">
              <label className="choice"><input type="radio" name="side" value="investor" defaultChecked={finances} /><span><b>I finance trade</b><span className="small soft">See where your capital is, what has been counted and what is at risk.</span></span></label>
              <label className="choice"><input type="radio" name="side" value="investee" defaultChecked={p.joiningAs === "investee"} /><span><b>My business receives finance</b><span className="small soft">See your verified progress, what you owe and what your investor sees.</span></span></label>
            </div></fieldset></ActionForm>}
            {step === 2 && <><ActionForm key="business" action={saveBusiness} submit="Continue">
              <Field label="Business name" name="business" autoComplete="organization" hint="As it appears on your contracts" />
              <Field label={finances ? "What you finance" : "What you trade"} name="sector" placeholder={finances ? "Agriculture" : "Sesame and soybeans"} />
              <Field label="Town or city" name="location" autoComplete="address-level2" />
            </ActionForm><p className="small" style={{ marginTop: "1.25rem" }}>You chose “{finances ? "I finance trade" : "My business receives finance"}”. <Link className="link" href="/welcome?change=1">Change this</Link></p></>}
            {step === 3 && <div className="stack">
              <Measure big label="Goods counted" value="80 t of 100 t" total={100} solid={80} due={100} bad foot="Example: 20% short of what was due" />
              <Key />
              <p>{finances ? "The box is what your money was meant to buy. Prudent visits, counts, and fills in only what it has confirmed. If too much is missing, you get an alert and a recommendation." : "The box is what you agreed to buy. Prudent visits, counts, and fills in only what it has confirmed. If you fall behind, you see the same alert as your investor, with advice on putting it right."}</p>
              <ActionForm key="finish" action={finishWelcome} submit="Go to my dashboard" />
            </div>}
          </section>
          <aside className="sheet"><h2>Setting up</h2><ol className="time">
            <li className="solid"><div>Your account<p className="small soft">Done</p></div></li>
            {STEPS.map((t, i) => <li key={t} className={i < step && !(i === 0 && !p.emailVerified) ? "solid" : ""} aria-current={i === step ? "step" : undefined}><div>{i === step ? <b>{t}</b> : t}<p className="small soft">{i === 0 && step > 0 && !p.emailVerified ? "Not confirmed. We could not email you." : i < step ? "Done" : i === step ? "You are here" : "Next"}</p></div></li>)}
          </ol></aside>
        </div>
      </main>
    </>
  );
}
