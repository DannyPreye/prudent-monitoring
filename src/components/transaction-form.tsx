"use client";
import Link from "next/link";
import { useState } from "react";
import { margin } from "@/lib/calc";
import { naira, pct, tonnesText } from "@/lib/format";
import { createTransaction } from "@/server/actions";
import { ActionForm, Field } from "./form";

type Opt = { id: string; name: string };
const options = (l: Opt[], prompt: string) => <><option value="">{prompt}</option>{l.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</>;
export function TransactionForm({ investees, investors, commodities }: { investees: Opt[]; investors: Opt[]; commodities: Opt[] }) {
  const [f, setF] = useState<Record<string, string>>({ shortfallThresholdPct: "10" });
  const [steps, setSteps] = useState([1, 2]);
  const n = (k: string) => Number(f[k]) || 0;
  const name = (l: Opt[], k: string) => l.find((o) => o.id === f[k])?.name;
  const m = n("buyPerTonne") && n("sellPerTonne") ? margin(n("buyPerTonne"), n("sellPerTonne")) : null;
  const limit = n("shortfallThresholdPct"), vol = n("expectedTonnes");
  return (
    <div className="split">
      <div className="sheet" onChange={(e) => { const t = e.target as unknown as HTMLInputElement; if (t.name) setF((p) => ({ ...p, [t.name]: t.value })); }}>
        <ActionForm action={createTransaction} submit="Open the record">
          <fieldset style={{ borderTop: 0, paddingTop: 0 }}><legend>Who is involved</legend><div className="grid2">
            <Field as="select" label="Investee" name="ownerId" hint="Owns the record">{options(investees, "Choose a business")}</Field>
            <Field as="select" label="Investor" name="investorId" hint="Can see it until the contract ends">{options(investors, "Choose an investor")}</Field>
            <Field label="Contract reference" name="contractRef" />
            <Field label="Capital deployed, in naira" name="principal" inputMode="numeric" placeholder="50000000" />
            <p className="small soft wide">Someone missing? <Link className="link" href="/profiles">Add their profile</Link> first.</p>
          </div></fieldset>
          <fieldset><legend>What was agreed</legend><div className="grid2">
            <Field wide label="Short title" name="title" placeholder="Sesame for export, Kano" />
            <Field as="select" label="Commodity" name="commodityId">{options(commodities, "Choose a commodity")}</Field>
            <Field label="Agreed volume, in tonnes" name="expectedTonnes" inputMode="decimal" />
            <Field wide as="textarea" label="Commercial activity" name="activity" hint="What the business will buy, handle and sell" />
            <Field label="Starts" name="startsOn" type="date" /><Field label="Ends" name="endsOn" type="date" />
            <Field label="Buying price per tonne, in naira" name="buyPerTonne" inputMode="numeric" hint="Optional" /><Field label="Planned selling price per tonne" name="sellPerTonne" inputMode="numeric" hint="Optional" />
          </div></fieldset>
          <fieldset><legend>Milestones</legend><div className="form">
            {steps.map((k, i) => <div className="grid2" key={k}><Field label={`Milestone ${i + 1}`} name="milestoneTitle" placeholder={i ? "Goods sold and principal repaid" : "Full volume in warehouse"} /><Field label="Due" name="milestoneDue" type="date" /></div>)}
            <button type="button" className="btn quiet slim" onClick={() => setSteps((l) => [...l, Math.max(...l) + 1])}>Add a milestone</button>
          </div></fieldset>
          <fieldset><legend>When to raise an alert</legend><div className="grid2">
            <Field label="Volume short by more than, %" name="shortfallThresholdPct" inputMode="decimal" defaultValue="10" /><Field label="Market price down by more than, %" name="priceDropThresholdPct" inputMode="decimal" defaultValue="10" hint="Over the last 30 days" />
          </div></fieldset>
        </ActionForm>
      </div>
      <aside className="sheet lg:sticky lg:top-5" aria-live="polite"><h2>What this sets up</h2><div className="rows">
        <p>{name(investors, "investorId") ?? "The investor"} puts {n("principal") ? <b>{naira(n("principal") * 100)}</b> : "capital"} into {name(investees, "ownerId") ?? "the investee"}.</p>
        <p>{vol && limit ? <>An alert is raised automatically if a published count falls below <b>{tonnesText(Math.round(vol * (100 - limit) * 10) / 1000)}</b> of {tonnesText(vol)}.</> : "Add a volume to see when an alert would be raised."}</p>
        <p>{m ? <>The planned margin is <b>{naira(m.perTonne * 100)} per tonne</b>, or {pct(m.pct)} of the selling price.</> : "Add both prices to see the planned margin."}</p>
        {!!(vol && n("buyPerTonne") && n("principal")) && <p>Buying the full volume costs <b>{naira(vol * n("buyPerTonne") * 100)}</b>{vol * n("buyPerTonne") > n("principal") ? ", which is more than the capital deployed." : "."}</p>}
      </div></aside>
    </div>
  );
}
