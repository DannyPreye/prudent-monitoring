"use client";
import { useRef, useState } from "react";
import { procurementRisk, shortfallPct } from "@/lib/calc";
import { inRed, pct, today, tonnesText } from "@/lib/format";
import { MAX_UPLOAD, tooBig, weight } from "@/lib/uploads";
import { saveDraft } from "@/server/actions";
import { typedNumber } from "./amounts";
import { FilePicker, fit } from "./files";
import { Field, Problems, Say, useSend, type Action } from "./form";
import { Icon } from "./icons";
import { Stack, StackKey } from "./stack";
import { Card } from "./ui";

type Props = {
  transactionId: string;
  readers: string;
  expected: number;
  limit: number;
  milestones: { id: string; title: string; done: boolean }[];
  report?: {
    id: string;
    title: string;
    visitedOn: string;
    location: string;
    findings: string;
    tonnesToDate: number | null;
    tonnesDueByVisit: number | null;
    milestoneIds: string[];
  };
  /** How many files are attached already, and what shows them. */
  attached?: number;
  children?: React.ReactNode;
};

/** Files that are too big are caught here, because the host would refuse the whole report. */
const save: Action = async (before, data) => {
  const files = await fit(data.getAll("files").filter((x): x is File => x instanceof File && x.size > 0));
  if (weight(files) > MAX_UPLOAD) return { error: inRed(1), fields: { files: tooBig(files) }, n: Date.now() };
  data.delete("files");
  for (const f of files) data.append("files", f);
  return saveDraft(before, data);
};

/** Writes or edits a draft, and shows what publishing it would do before anyone publishes. */
export function ReportForm({
  transactionId,
  readers,
  expected,
  limit,
  milestones,
  report: r,
  attached = 0,
  children,
}: Props) {
  const form = useRef<HTMLFormElement>(null),
    { state, send, pending } = useSend(save, { form });
  const [count, setCount] = useState(r?.tonnesToDate?.toString() ?? ""),
    [due, setDue] = useState((r?.tonnesDueByVisit ?? expected).toString());
  const c = typedNumber(count),
    d = typedNumber(due),
    ready = c >= 0 && d > 0;
  const goods = { expectedTonnes: expected, verifiedTonnes: ready ? c : null, dueTonnes: d > 0 ? d : expected },
    risk = ready ? procurementRisk(d, c, limit) : null,
    short = ready ? shortfallPct(d, c) : 0;
  return (
    <Problems of={state.fields}>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-5">
          <form id="report" ref={form} noValidate onSubmit={send} className="contents">
            <input type="hidden" name="transactionId" value={transactionId} />
            {r && <input type="hidden" name="reportId" value={r.id} />}
            <Card title="The visit">
              <div className="pair">
                <Field wide label="Title" name="title" defaultValue={r?.title} placeholder="Warehouse count, Kano" />
                <Field label="Date of visit" name="visitedOn" type="date" max={today()} defaultValue={r?.visitedOn} />
                <Field label="Where" name="location" defaultValue={r?.location} placeholder="Warehouse 2, Kano" />
              </div>
            </Card>
            <Card title="What you counted" note="Leave the count empty if you did not count this time.">
              <div className="pair">
                <Field
                  label="Total tonnes counted so far"
                  name="tonnesToDate"
                  inputMode="decimal"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  hint="Everything to date, not only this visit"
                />
                <Field
                  label="Tonnes due by this visit"
                  name="tonnesDueByVisit"
                  inputMode="decimal"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                  hint="Lower this if buying is still under way"
                />
              </div>
            </Card>
            <Card title="What you found">
              <div className="form">
                <Field
                  as="textarea"
                  rows={8}
                  label="Findings"
                  name="findings"
                  defaultValue={r?.findings}
                  hint="Say what you saw, how you checked it, and anything that worries you."
                />
                <fieldset>
                  <legend className="mb-2 font-[570]">Milestones this visit confirms</legend>
                  <div className="grid gap-2">
                    {milestones.map((m) => (
                      <label className="tick" key={m.id}>
                        <input
                          type="checkbox"
                          name="milestoneIds"
                          value={m.id}
                          defaultChecked={r?.milestoneIds.includes(m.id)}
                        />
                        <span>
                          {m.title}
                          {m.done && <span className="meta"> (already confirmed)</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </Card>
          </form>
          <Card title="Evidence" note="At least one file is needed before the report can be verified.">
            <div className="grid gap-5">
              {children}
              {/* A new picker after each upload, so nothing is sent twice. */}
              <FilePicker key={attached} form="report" />
            </div>
          </Card>
        </div>
        <Card title="What publishing will show" className="xl:sticky xl:top-6">
          <Stack goods={goods} still small />
          <div className="mt-3">
            <StackKey goods={goods} />
          </div>
          <div className="mt-5" aria-live="polite">
            {!ready ? (
              <p className="text-soft">Enter a count to see what {readers} will see.</p>
            ) : risk ? (
              <p className="say bad">
                <Icon name="alert" size={18} className="mt-0.5" />
                Publishing this will raise an alert: {pct(risk.pct)} short, over the {pct(limit)} limit.
              </p>
            ) : (
              <p className="say">
                <Icon name="check" size={18} className="mt-0.5" />
                No volume alert: {tonnesText(c)} is{" "}
                {short ? `${pct(short)} short, inside the ${pct(limit)} limit` : "at or above what was due"}.
              </p>
            )}
          </div>
        </Card>
      </div>
      <div className="bar">
        <div className="min-w-0 flex-1 basis-64">
          <Say state={state}>
            <p className="meta">
              {r
                ? "Verifying locks the report. Nobody outside Prudent sees it until you publish."
                : "A draft stays inside Prudent. You check and publish it next."}
            </p>
          </Say>
        </div>
        <button form="report" className={`btn ${r ? "second" : ""}`} disabled={pending}>
          {pending ? "Working…" : "Save draft"}
        </button>
        {r && (
          <button form="report" name="verify" value="1" className="btn" disabled={pending}>
            <Icon name="shield" size={18} />
            Save and verify
          </button>
        )}
      </div>
    </Problems>
  );
}
