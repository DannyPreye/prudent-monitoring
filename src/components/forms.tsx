"use client";
import { useState } from "react";
import { day, nairaFull, today } from "@/lib/format";
import {
  addInvestor,
  createCommodity,
  createOrganisation,
  enterPrice,
  invitePerson,
  raiseAlert,
  recommend,
  recordRepayment,
  updateOrganisation,
  type FormState,
} from "@/server/actions";
import { ActionForm, Field } from "./form";

export type Option = { id: string; name: string };
export const Options = ({ of, prompt }: { of: Option[]; prompt?: string }) => (
  <>
    {prompt && <option value="">{prompt}</option>}
    {of.map((o) => (
      <option key={o.id} value={o.id}>
        {o.name}
      </option>
    ))}
  </>
);

/* ---- Money ---- */
export function RepaymentForm({ investors }: { investors: (Option & { outstanding: number })[] }) {
  // Whoever was chosen leaves the list once they are repaid in full.
  const [id, setId] = useState(investors[0].id),
    from = investors.find((i) => i.id === id) ?? investors[0];
  return (
    <ActionForm action={recordRepayment} submit="Record repayment">
      {investors.length > 1 ? (
        <Field as="select" label="Paid to" name="mandateId" value={from.id} onChange={(e) => setId(e.target.value)}>
          <Options of={investors} />
        </Field>
      ) : (
        <input type="hidden" name="mandateId" value={from.id} />
      )}
      <Field
        label="Amount, in naira"
        name="amount"
        inputMode="numeric"
        amount="naira"
        hint={`Up to ${nairaFull(from.outstanding)}. Principal only.`}
      />
      <Field label="Date paid" name="paidOn" type="date" max={today()} />
      <Field
        label="Bank reference"
        name="reference"
        hint="Each reference can be used once, so a payment is never counted twice."
      />
    </ActionForm>
  );
}
export function InvestorForm({
  transactionId,
  investors,
  startsOn,
}: {
  transactionId: string;
  investors: Option[];
  startsOn: string;
}) {
  return (
    <ActionForm action={addInvestor} submit="Add this investor">
      <input type="hidden" name="transactionId" value={transactionId} />
      <Field as="select" label="Investor" name="investorId">
        <Options of={investors} prompt="Choose an investor" />
      </Field>
      <Field label="Contract reference" name="contractRef" />
      <Field label="Capital deployed, in naira" name="principal" inputMode="numeric" amount="naira" />
      <Field
        label="Contract starts"
        name="effectiveFrom"
        type="date"
        defaultValue={startsOn}
        hint={`The transaction started on ${day(startsOn)}.`}
      />
    </ActionForm>
  );
}

/* ---- Risk ---- */
export function RecommendForm({ alertId, parties }: { alertId: string; parties: string[] }) {
  return (
    <ActionForm action={recommend} submit="Share with both parties" icon="send">
      <input type="hidden" name="alertId" value={alertId} />
      <Field as="textarea" label="What should happen" name="action" />
      <Field
        as="select"
        label="Who acts"
        name="owner"
        hint={parties.length > 2 && "What you ask of one investor is not shown to the others."}
      >
        {[...parties, "Prudent"].map((p) => (
          <option key={p}>{p}</option>
        ))}
      </Field>
      <Field label="Do it by" name="dueOn" type="date" min={today()} hint="Optional" />
    </ActionForm>
  );
}
export function AlertForm({ transactionId }: { transactionId: string }) {
  return (
    <ActionForm action={raiseAlert} submit="Raise the alert">
      <input type="hidden" name="transactionId" value={transactionId} />
      <Field label="What is the risk?" name="title" placeholder="Warehouse licence expires this month" />
      <Field as="textarea" label="What you know" name="detail" />
      <Field as="select" label="How serious is it?" name="severity">
        <option value="watch">Watch: keep an eye on it</option>
        <option value="high">High: act soon</option>
        <option value="critical">Critical: act now</option>
      </Field>
    </ActionForm>
  );
}

/* ---- Businesses and people ---- */
type Business = {
  id: string;
  name: string;
  sector: string | null;
  location: string | null;
  contactName: string | null;
  contactEmail: string | null;
};
const BusinessFields = ({ b, what }: { b?: Business; what: string }) => (
  <>
    <Field label="Name" name="name" defaultValue={b?.name} hint="As it appears on contracts" />
    <Field label={what} name="sector" defaultValue={b?.sector ?? ""} hint="Optional" />
    <Field label="Town or city" name="location" defaultValue={b?.location ?? ""} hint="Optional" />
    <Field label="Contact person" name="contactName" defaultValue={b?.contactName ?? ""} hint="Optional" />
    <Field
      label="Contact email"
      name="contactEmail"
      type="email"
      defaultValue={b?.contactEmail ?? ""}
      hint="Optional"
    />
  </>
);
export function AddBusinessForm({
  kind,
  onDone,
}: {
  /** Leave out to let people choose. */ kind?: "investor" | "investee";
  onDone?: (s: FormState) => void;
}) {
  return (
    <ActionForm action={createOrganisation} submit="Add this business" onDone={onDone}>
      {kind ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <Field as="select" label="Type" name="kind">
          <option value="investee">Investee: receives finance and owns its records</option>
          <option value="investor">Investor: finances transactions</option>
        </Field>
      )}
      <BusinessFields what="What it trades or finances" />
    </ActionForm>
  );
}
export function EditBusinessForm({ b }: { b: Business }) {
  return (
    <ActionForm action={updateOrganisation} submit="Save changes">
      <input type="hidden" name="id" value={b.id} />
      <BusinessFields b={b} what="What it trades or finances" />
    </ActionForm>
  );
}
export function InviteForm({
  orgId,
  team,
}: {
  /** A business, or "prudent" for a colleague. */ orgId: string;
  team?: boolean;
}) {
  return (
    <ActionForm action={invitePerson} submit="Make the invitation" icon="mail">
      <input type="hidden" name="orgId" value={orgId} />
      <Field label="Name" name="name" />
      <Field label="Email" name="email" type="email" />
      {team && (
        <label className="tick">
          <input type="checkbox" name="isAdmin" value="1" />
          <span>
            <b>Make them an admin</b>
            <span className="meta block">
              Admins can invite people, switch accounts off and deal with new businesses.
            </span>
          </span>
        </label>
      )}
    </ActionForm>
  );
}

/* ---- Prices ---- */
export function CommodityForm({ onDone }: { onDone?: (s: FormState) => void }) {
  return (
    <ActionForm action={createCommodity} submit="Add this commodity" onDone={onDone}>
      <Field label="Name" name="name" placeholder="Cocoa beans" />
      <Field
        label="What its price describes"
        name="benchmark"
        placeholder="Dried cocoa beans, farm gate, Ondo"
        hint="No feed covers it yet, so you enter its prices by hand. They are labelled that way."
      />
    </ActionForm>
  );
}
export function PriceForm({ commodities, chosen }: { commodities: Option[]; chosen?: string }) {
  return (
    <ActionForm action={enterPrice} submit="Save price">
      <Field as="select" label="Commodity" name="commodityId" defaultValue={chosen}>
        <Options of={commodities} />
      </Field>
      <div className="pair">
        <Field label="Price" name="price" inputMode="decimal" wide />
        <Field as="select" label="Currency" name="currency">
          <option value="NGN">Naira</option>
          <option value="USD">US dollars</option>
        </Field>
        <Field as="select" label="For each" name="unit">
          <option value="kg">Kilogram</option>
          <option value="tonne">Tonne</option>
        </Field>
      </div>
      <Field label="Date of the price" name="asOf" type="date" max={today()} defaultValue={today()} />
      <Field label="Where it came from" name="source" placeholder="Dawanau market, Kano" />
      <Field label="Link to the source" name="sourceUrl" type="url" placeholder="https://" />
    </ActionForm>
  );
}
