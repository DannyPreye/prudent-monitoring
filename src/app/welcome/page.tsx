import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { ActionForm, Choices, Field } from "@/components/form";
import { Icon, type IconName } from "@/components/icons";
import { Stack, StackKey } from "@/components/stack";
import { Steps } from "@/components/steps";
import { Notice } from "@/components/ui";
import { getDb } from "@/db";
import { chooseSide, finishWelcome, resendVerification, saveBusiness, signOut } from "@/server/actions";
import { currentPerson } from "@/server/auth";
import { mustConfirm, testSender } from "@/server/mail";
import { linkWaiting } from "@/server/people";

export const metadata = { title: "Welcome" };
const LABELS = ["Email", "Your role", "Your business", "How it works"];
const EXAMPLE = { expectedTonnes: 100, verifiedTonnes: 80, dueTonnes: 100 };
const SIDES: { value: string; icon: IconName; title: string; note: string }[] = [
  {
    value: "investor",
    icon: "money",
    title: "I finance trade",
    note: "See where your capital is, what has been counted and what is at risk.",
  },
  {
    value: "investee",
    icon: "building",
    title: "My business receives finance",
    note: "See your verified progress, what you owe and what your investor sees.",
  },
];

/** The step comes from what has been saved, so people always return to where they stopped. */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
  const p = await currentPerson();
  if (!p) redirect("/login");
  if (p.role && p.onboardedAt) redirect("/");
  const step = mustConfirm(p) ? 0 : p.role ? 3 : p.joiningAs && !(await searchParams).change ? 2 : 1,
    finances = p.joiningAs === "investor";
  const sent = step > 0 || (await linkWaiting(getDb(), p.id)),
    skipped = step > 0 && !p.emailVerified;
  const [title, intro] = [
    sent
      ? ["Check your inbox", `We sent a link to ${p.email}.`]
      : ["Confirm your email", `There is no working link for ${p.email} right now.`],
    ["What brings you to Prudent?", "This decides what your dashboard shows."],
    ["Tell us about your business", "Prudent uses this to confirm who you are."],
    ["One picture to know", "Every record in your dashboard is drawn this way."],
  ][step];
  return (
    <>
      <header className="on-dark bg-rail text-white">
        <div className="container mx-auto flex min-h-[68px] items-center justify-between gap-4 px-5 lg:px-9">
          <Brand note="Trade finance monitoring" />
          <form action={signOut} className="flex items-center gap-4">
            <span className="hidden text-rail-text sm:inline">{p.name}</span>
            <button className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-[590] hover:bg-white/10">
              <Icon name="leave" size={18} />
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="container mx-auto px-5 py-8 lg:px-9 lg:py-12">
        <Steps
          label="Setting up"
          items={LABELS.map((label, i) => ({
            label,
            state: i === 0 && skipped ? "missed" : i < step ? "done" : i === step ? "now" : "next",
            note: i === 0 && skipped ? "Not confirmed" : undefined,
          }))}
        />
        {step === 1 && skipped && (
          <div className="mx-auto mt-8 -mb-3 max-w-3xl">
            <Notice tone="wait" icon="mail" title="We could not email you, and you can carry on">
              <p className="[overflow-wrap:anywhere]">
                {testSender() ? "Email is in test mode on this site, so no" : "No"} confirmation link could reach{" "}
                {p.email}. Prudent will see that your address is not confirmed.
              </p>
            </Notice>
          </div>
        )}
        <section className="card mx-auto mt-8 max-w-3xl p-6 sm:p-9">
          <h1>{title}</h1>
          <p className="mt-2 mb-7 text-soft [overflow-wrap:anywhere]">{intro}</p>
          {step === 0 && (
            <>
              <p className="prose-width mb-6">
                {sent
                  ? "Open the link in that email to carry on. It works for 24 hours. If it is not there after a minute, check your spam folder."
                  : "Either the email could not be sent or its link has expired. Your account is safe. Send a new link to carry on."}
              </p>
              <ActionForm
                key="resend"
                action={resendVerification}
                submit={sent ? "Send it again" : "Send a new link"}
                icon="mail"
                look={sent ? "second" : ""}
                inline
              />
              <p className="meta mt-6">Wrong address? Sign out, then create an account with the right one.</p>
            </>
          )}
          {step === 1 && (
            <ActionForm key="side" action={chooseSide} submit="Continue" inline>
              <Choices label="What you do" name="side">
                <div className="grid gap-3 sm:grid-cols-2">
                  {SIDES.map((s) => (
                    <label key={s.value} className="tick !p-5">
                      <input type="radio" name="side" value={s.value} defaultChecked={p.joiningAs === s.value} />
                      <span className="grid gap-1.5">
                        <Icon name={s.icon} size={26} className="text-green" />
                        <b className="text-[1.0625rem]">{s.title}</b>
                        <span className="text-soft">{s.note}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </Choices>
            </ActionForm>
          )}
          {step === 2 && (
            <>
              <ActionForm key="business" action={saveBusiness} submit="Continue" inline>
                <Field
                  label="Business name"
                  name="business"
                  autoComplete="organization"
                  hint="As it appears on your contracts"
                />
                <Field
                  label={finances ? "What you finance" : "What you trade"}
                  name="sector"
                  placeholder={finances ? "Agriculture" : "Sesame and soybeans"}
                />
                <Field label="Town or city" name="location" autoComplete="address-level2" />
              </ActionForm>
              <p className="meta mt-6">
                You chose “{finances ? "I finance trade" : "My business receives finance"}”.{" "}
                <Link className="link" href="/welcome?change=1">
                  Change this
                </Link>
              </p>
            </>
          )}
          {step === 3 && (
            <div className="grid gap-6">
              <div>
                <p className="mb-4">
                  <span className="figure text-[2.25rem]">80 t</span>{" "}
                  <span className="text-soft">counted of 100 t agreed</span>
                </p>
                <Stack goods={EXAMPLE} />
                <div className="mt-4">
                  <StackKey goods={EXAMPLE} />
                </div>
              </div>
              <p className="prose-width">
                {finances
                  ? "Each sack is a tonne your money was meant to buy. Prudent visits, counts, and fills in only what it has confirmed. If too much is missing, you get an alert and a recommendation."
                  : "Each sack is a tonne you agreed to buy. Prudent visits, counts, and fills in only what it has confirmed. If you fall behind, you see the same alert as your investor, with advice on putting it right."}
              </p>
              <ActionForm key="finish" action={finishWelcome} submit="Go to my dashboard" inline />
            </div>
          )}
        </section>
      </main>
    </>
  );
}
