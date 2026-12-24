"use client";
import { useEffect, useRef, useState } from "react";
import { margin } from "@/lib/calc";
import { day, naira, pct, tonnesText } from "@/lib/format";
import { transactionInput } from "@/lib/inputs";
import { createTransaction, type FormState } from "@/server/actions";
import { AgreedFields, isBlank, LimitFields, MilestoneFields, type MilestoneRow } from "./agreement-fields";
import { typedNumber } from "./amounts";
import { Drawer } from "./drawer";
import { Field, Problems, Say, useSend } from "./form";
import { AddBusinessForm, CommodityForm, Options, type Option } from "./forms";
import { Icon } from "./icons";
import { Stack } from "./stack";
import { Steps } from "./steps";
import { Card, Facts } from "./ui";

const STEPS = [
  { label: "Who", title: "Who is involved?", fields: ["ownerId", "investorId", "contractRef", "principal"] },
  {
    label: "Goods",
    title: "What was agreed?",
    fields: ["title", "commodityId", "activity", "expectedTonnes", "startsOn", "endsOn", "buyPerTonne", "sellPerTonne"],
  },
  {
    label: "Milestones",
    title: "What has to happen, and by when?",
    fields: ["milestones", "shortfallThresholdPct", "priceDropThresholdPct"],
  },
  { label: "Review", title: "Is this right?", fields: [] },
];
const LAST = STEPS.length - 1;
const stepOf = (field: string) =>
  Math.max(
    0,
    STEPS.findIndex((s) => s.fields.includes(field.split(".")[0])),
  );
type Adding = "investee" | "investor" | "commodity";

/** Checks with the same rules the server uses, so mistakes show up on the step where they were made. */
function problemsIn(values: Record<string, unknown>): Record<string, string> {
  const r = transactionInput.safeParse(values);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]).reverse());
}

export function TransactionWizard({
  start,
  investees,
  investors,
  commodities,
}: {
  /** Answers that are already known. */ start?: Record<string, string>;
  investees: Option[];
  investors: Option[];
  commodities: (Option & { slug: string })[];
}) {
  const form = useRef<HTMLFormElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    { state, send, pending } = useSend(createTransaction, { form });
  const [step, setStep] = useState(0),
    [found, setFound] = useState<Record<string, string>>({}),
    [seen, setSeen] = useState(state.n);
  const [f, setF] = useState<Record<string, string>>({
    shortfallThresholdPct: "10",
    priceDropThresholdPct: "10",
    ...start,
  });
  const [rows, setRows] = useState<MilestoneRow[]>([
    { key: 1, title: "", dueOn: "" },
    { key: 2, title: "", dueOn: "" },
  ]);
  const [adding, setAdding] = useState<Adding | null>(null),
    [made, setMade] = useState<Record<Adding, Option[]>>({ investee: [], investor: [], commodity: [] });
  const lists = {
    investee: [...investees, ...made.investee],
    investor: [...investors, ...made.investor],
    commodity: [...commodities, ...made.commodity],
  };

  // The server has the last word. If it finds something, go to the step that can fix it.
  if (state.n !== seen) {
    setSeen(state.n);
    setFound(state.fields ?? {});
    if (state.fields) setStep(Math.min(...Object.keys(state.fields).map(stepOf)));
  }
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  const goTo = (n: number) => {
    moved.current = true;
    setStep(n);
  };

  const answers = { ...f, milestones: rows.filter((r) => !isBlank(r)).map(({ title, dueOn }) => ({ title, dueOn })) };
  const next = (e: React.FormEvent<HTMLFormElement>) => {
    if (step === LAST) return send(e);
    e.preventDefault();
    const here = Object.fromEntries(
      Object.entries(problemsIn(answers)).filter(
        ([k]) => stepOf(k) === step && STEPS[step].fields.includes(k.split(".")[0]),
      ),
    );
    setFound(here);
    if (!Object.keys(here).length) return goTo(step + 1);
    requestAnimationFrame(() =>
      (
        form.current?.querySelector<HTMLElement>("fieldset:not([hidden]) [aria-invalid=true]") ??
        form.current?.querySelector<HTMLElement>("[role=alert]")
      )?.focus(),
    );
  };
  const keep = (e: React.FormEvent<HTMLFormElement>) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name && !name.startsWith("milestone")) setF((p) => ({ ...p, [name]: value }));
  };
  const pick = (what: Adding, field: string) => (s: FormState) => {
    if (!s.made) return;
    setMade((p) => ({ ...p, [what]: [...p[what], s.made!] }));
    setF((p) => ({ ...p, [field]: s.made!.id }));
    setAdding(null);
  };
  const chooser = (what: Adding, field: string, label: string, prompt: string, hint: string) => (
    <div>
      <Field
        as="select"
        label={label}
        name={field}
        hint={hint}
        value={f[field] ?? ""}
        onChange={(e) => setF((p) => ({ ...p, [field]: e.target.value }))}
      >
        <Options of={lists[what]} prompt={prompt} />
      </Field>
      <button
        type="button"
        className="link mt-1.5 inline-flex min-h-8 items-center gap-1.5 text-sm"
        onClick={() => setAdding(what)}
      >
        <Icon name="plus" size={15} />
        Not in the list? Add it
      </button>
    </div>
  );
  const topProblem = found.milestones ?? (step === LAST ? state.error : undefined);
  return (
    <>
      <div className="mb-6">
        <Steps
          label="Steps to open a transaction"
          items={STEPS.map((s, i) => ({ label: s.label, state: i < step ? "done" : i === step ? "now" : "next" }))}
        />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Problems of={found}>
          <form ref={form} noValidate onSubmit={next} onChange={keep} className="card p-5 sm:p-7">
            <h2 ref={heading} tabIndex={-1} className="mb-5 text-xl tracking-[-0.018em] outline-none">
              {STEPS[step].title}
            </h2>
            <fieldset hidden={step !== 0} aria-label={STEPS[0].title}>
              <div className="pair">
                {chooser(
                  "investee",
                  "ownerId",
                  "Investee",
                  "Choose a business",
                  "Receives the finance and owns this record",
                )}
                {chooser(
                  "investor",
                  "investorId",
                  "Investor",
                  "Choose an investor",
                  "Can read this record until the contract ends",
                )}
                <Field label="Contract reference" name="contractRef" placeholder="INV-A/2026/001" />
                <Field
                  label="Capital deployed, in naira"
                  name="principal"
                  inputMode="numeric"
                  amount="naira"
                  placeholder="50,000,000"
                />
              </div>
            </fieldset>
            <fieldset hidden={step !== 1} aria-label={STEPS[1].title}>
              <AgreedFields
                commodity={chooser(
                  "commodity",
                  "commodityId",
                  "Commodity",
                  "Choose a commodity",
                  "Links the transaction to its market price",
                )}
              />
            </fieldset>
            <fieldset hidden={step !== 2} aria-label={STEPS[2].title}>
              {f.startsOn && f.endsOn && (
                <p className="mb-4 text-soft">
                  The agreement runs from {day(f.startsOn)} to {day(f.endsOn)}. Every milestone falls inside it.
                </p>
              )}
              <MilestoneFields rows={rows} onChange={setRows} from={f.startsOn} to={f.endsOn} />
              <h3 className="mt-8 mb-1 text-[1.0625rem]">When should an alert be raised?</h3>
              <p className="mb-4 text-soft">Both parties are told automatically once a limit is passed.</p>
              <LimitFields />
            </fieldset>
            {step === LAST && <Review f={f} lists={lists} rows={rows} change={goTo} />}
            {topProblem && (
              <div className="mt-5">
                <Say state={{ error: topProblem }} />
              </div>
            )}
            <div className="mt-7 flex flex-wrap justify-between gap-3 border-t border-line pt-5">
              {step > 0 ? (
                <button
                  type="button"
                  className="btn second"
                  onClick={() => {
                    setFound({});
                    goTo(step - 1);
                  }}
                >
                  <Icon name="back" size={18} />
                  Back
                </button>
              ) : (
                <span />
              )}
              <button className="btn" disabled={pending}>
                {step < LAST ? (
                  <>
                    Continue
                    <Icon name="next" size={18} />
                  </>
                ) : pending ? (
                  "Working…"
                ) : (
                  "Open the record"
                )}
              </button>
            </div>
          </form>
        </Problems>
        {step < LAST && <Preview f={f} lists={lists} />}
      </div>
      <Drawer
        open={adding === "investee"}
        onClose={() => setAdding(null)}
        title="Add an investee"
        intro="The business that receives the finance. It owns the record."
      >
        <AddBusinessForm kind="investee" onDone={pick("investee", "ownerId")} />
      </Drawer>
      <Drawer
        open={adding === "investor"}
        onClose={() => setAdding(null)}
        title="Add an investor"
        intro="They see this record as soon as it is opened, once they have a login."
      >
        <AddBusinessForm kind="investor" onDone={pick("investor", "investorId")} />
      </Drawer>
      <Drawer open={adding === "commodity"} onClose={() => setAdding(null)} title="Add a commodity">
        <CommodityForm onDone={pick("commodity", "commodityId")} />
      </Drawer>
    </>
  );
}

type Lists = Record<Adding, (Option & { slug?: string })[]>;
const nameIn = (l: Option[], id?: string) => l.find((o) => o.id === id)?.name;

/** Shows what these answers set up, while they are being typed. */
function Preview({ f, lists }: { f: Record<string, string>; lists: Lists }) {
  const capital = typedNumber(f.principal),
    volume = typedNumber(f.expectedTonnes),
    buy = typedNumber(f.buyPerTonne),
    sell = typedNumber(f.sellPerTonne),
    limit = typedNumber(f.shortfallThresholdPct);
  const plan = buy > 0 && sell > 0 ? margin(buy, sell) : null,
    cost = volume * buy;
  return (
    <Card title="What this sets up" className="xl:sticky xl:top-6">
      <div className="grid gap-4" aria-live="polite">
        <p className="text-[1.0625rem] leading-relaxed">
          <b>{nameIn(lists.investor, f.investorId) ?? "The investor"}</b> puts{" "}
          <b>{capital > 0 ? naira(capital * 100) : "capital"}</b> into{" "}
          <b>{nameIn(lists.investee, f.ownerId) ?? "the investee"}</b>.
        </p>
        {volume > 0 && volume <= 1e8 && (
          <div className="border-t border-line pt-4">
            <Stack goods={{ expectedTonnes: volume, verifiedTonnes: null, dueTonnes: volume }} small still />
            <p className="mt-3">
              <b>{tonnesText(volume)}</b> of {nameIn(lists.commodity, f.commodityId)?.toLowerCase() ?? "goods"} to be
              counted.{" "}
              {limit > 0 && limit < 100 && (
                <>
                  An alert is raised below <b>{tonnesText(Math.round(volume * (100 - limit) * 10) / 1000)}</b>.
                </>
              )}
            </p>
          </div>
        )}
        {plan && (
          <p className="border-t border-line pt-4">
            The planned margin is{" "}
            <b className={plan.perTonne < 0 ? "text-risk" : ""}>{naira(plan.perTonne * 100)} a tonne</b>, or{" "}
            {pct(plan.pct)} of the selling price.
          </p>
        )}
        {cost > 0 && capital > 0 && (
          <p className={cost > capital ? "say wait" : ""}>
            {cost > capital ? (
              `Buying the full volume costs ${naira(cost * 100)}, which is more than the capital deployed.`
            ) : (
              <>
                Buying the full volume costs <b>{naira(cost * 100)}</b>.
              </>
            )}
          </p>
        )}
      </div>
    </Card>
  );
}

function Review({
  f,
  lists,
  rows,
  change,
}: {
  f: Record<string, string>;
  lists: Lists;
  rows: MilestoneRow[];
  change: (step: number) => void;
}) {
  const cash = (k: string, after = "") =>
    typedNumber(f[k]) > 0 ? `${naira(typedNumber(f[k]) * 100)}${after}` : "Not set";
  const part = (step: number, title: string, body: React.ReactNode) => (
    <section className="py-5 first:pt-0 last:pb-0">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h3 className="text-[1.0625rem]">{title}</h3>
        <button type="button" className="link min-h-8 text-sm" onClick={() => change(step)}>
          Change<span className="sr-only"> {title.toLowerCase()}</span>
        </button>
      </div>
      {body}
    </section>
  );
  return (
    <div className="rows">
      {part(
        0,
        "Who is involved",
        <Facts
          items={[
            ["Investee", nameIn(lists.investee, f.ownerId)],
            ["Investor", nameIn(lists.investor, f.investorId)],
            ["Contract", f.contractRef],
            ["Capital deployed", cash("principal")],
          ]}
        />,
      )}
      {part(
        1,
        "What was agreed",
        <Facts
          items={[
            ["Title", f.title],
            ["Commodity", nameIn(lists.commodity, f.commodityId)],
            ["Agreed volume", tonnesText(typedNumber(f.expectedTonnes) || 0)],
            ["Runs", f.startsOn && f.endsOn ? `${day(f.startsOn)} to ${day(f.endsOn)}` : "Not set"],
            ["Buying price", cash("buyPerTonne", " a tonne")],
            ["Planned selling price", cash("sellPerTonne", " a tonne")],
          ]}
        />,
      )}
      {part(
        2,
        "Milestones and limits",
        <Facts
          items={[
            ...rows
              .filter((r) => !isBlank(r))
              .map((r): [string, string] => [r.title, r.dueOn ? day(r.dueOn) : "No date"]),
            ["Alert when goods are short by", `more than ${f.shortfallThresholdPct}%`],
            ["Alert when the price falls by", `more than ${f.priceDropThresholdPct}% in 30 days`],
          ]}
        />,
      )}
    </div>
  );
}
