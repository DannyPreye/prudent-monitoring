"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { changeAgreement } from "@/server/actions";
import { AgreedFields, LimitFields, MilestoneFields, type MilestoneRow, type Terms } from "./agreement-fields";
import { Field, Problems, Say, useSend } from "./form";
import { Card } from "./ui";

type Props = {
  transactionId: string;
  terms: Terms;
  milestones: { id: string; title: string; dueOn: string }[];
  locked: string[];
};

/** Changes what was agreed. Both parties see the change and the reason for it. */
export function AgreementForm({ transactionId, terms, milestones, locked }: Props) {
  const form = useRef<HTMLFormElement>(null),
    { state, send, pending } = useSend(changeAgreement, { form });
  const [rows, setRows] = useState<MilestoneRow[]>(milestones.map((m, i) => ({ key: i + 1, ...m })));
  return (
    <Problems of={state.fields}>
      <form ref={form} noValidate onSubmit={send} className="grid gap-5">
        <input type="hidden" name="transactionId" value={transactionId} />
        <Card title="What was agreed">
          <AgreedFields d={terms} />
        </Card>
        <Card title="Milestones">
          <MilestoneFields rows={rows} onChange={setRows} locked={locked} />
        </Card>
        <Card title="When to raise an alert">
          <LimitFields d={terms} />
        </Card>
        <Card title="Why is it changing?">
          <Field
            label="Reason"
            name="reason"
            hint="Both parties see this in the history, next to the old terms."
            placeholder="Delivery moved after the rains, agreed on 12 December"
          />
        </Card>
        <div className="bar">
          <div className="min-w-0 flex-1 basis-64">
            <Say state={state}>
              <p className="meta">The risk checks run again as soon as you save.</p>
            </Say>
          </div>
          <Link className="btn second" href={`/transactions/${transactionId}?tab=agreement`}>
            Cancel
          </Link>
          <button className="btn" disabled={pending}>
            {pending ? "Working…" : "Save the change"}
          </button>
        </div>
      </form>
    </Problems>
  );
}
