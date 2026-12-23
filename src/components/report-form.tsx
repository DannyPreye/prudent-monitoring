"use client";
import { useState } from "react";
import { procurementRisk, shortfallPct } from "@/lib/calc";
import { pct, today, tonnesText } from "@/lib/format";
import { saveDraft } from "@/server/actions";
import { ActionForm, Field } from "./form";

type Props = { transactionId: string; expected: number; limit: number; milestones: { id: string; title: string; done: boolean }[]; report?: { id: string; title: string; visitedOn: string; location: string; findings: string; tonnesToDate: number | null; tonnesDueByVisit: number | null; milestoneIds: string[] } };
/** Shows what publishing would do before anyone publishes. */
export function ReportForm({ transactionId, expected, limit, milestones, report: r }: Props) {
  const [count, setCount] = useState(r?.tonnesToDate?.toString() ?? ""), [due, setDue] = useState((r?.tonnesDueByVisit ?? expected).toString());
  const c = Number(count), d = Number(due), ready = count.trim() !== "" && c >= 0 && d > 0, risk = ready ? procurementRisk(d, c, limit) : null;
  return (
    <ActionForm action={saveDraft} submit="Save draft" quiet={!!r} also={r && { name: "verify", label: "Save and verify" }}>
      <input type="hidden" name="transactionId" value={transactionId} />{r && <input type="hidden" name="reportId" value={r.id} />}
      <div className="grid2">
        <Field wide label="Title" name="title" defaultValue={r?.title} placeholder="Warehouse count, Kano" />
        <Field label="Date of visit" name="visitedOn" type="date" max={today()} defaultValue={r?.visitedOn} /><Field label="Where" name="location" defaultValue={r?.location} />
        <Field label="Total tonnes counted so far" name="tonnesToDate" inputMode="decimal" value={count} onChange={(e) => setCount(e.target.value)} hint="Leave empty if you did not count" />
        <Field label="Tonnes due by this visit" name="tonnesDueByVisit" inputMode="decimal" value={due} onChange={(e) => setDue(e.target.value)} hint="Lower this if buying is still under way" />
      </div>
      <div aria-live="polite">{ready && <div className={`say${risk ? " bad" : ""}`}>
        <div className="bar" aria-hidden style={{ marginBottom: ".6rem" }}><i className="solid" style={{ width: `${Math.min(100, (c / Math.max(expected, c)) * 100)}%` }} />{d > c && <i className="gap" style={{ width: `${((Math.min(d, Math.max(expected, c)) - c) / Math.max(expected, c)) * 100}%` }} />}</div>
        {risk ? `Publishing this will raise an alert: ${pct(risk.pct)} short, over the ${pct(limit)} limit.` : `No volume alert: ${tonnesText(c)} is ${shortfallPct(d, c) ? `${pct(shortfallPct(d, c))} short, inside the ${pct(limit)} limit` : "at or above what was due"}.`}
      </div>}</div>
      <Field as="textarea" label="What you found" name="findings" defaultValue={r?.findings} />
      <fieldset><legend>Milestones this visit confirms</legend><div>{milestones.map((m) => <label className="check" key={m.id}><input type="checkbox" name="milestoneIds" value={m.id} defaultChecked={r?.milestoneIds.includes(m.id)} /><span>{m.title}{m.done && <span className="soft small"> (already confirmed)</span>}</span></label>)}</div></fieldset>
      <div className="field"><label htmlFor="files">Evidence</label><input id="files" type="file" name="files" multiple accept="application/pdf,image/jpeg,image/png,image/webp" /><span className="hint">Photos, documents or inspection reports. PDF, JPEG, PNG or WebP, up to 4 MB per save.</span></div>
    </ActionForm>
  );
}
