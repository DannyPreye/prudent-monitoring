"use client";
import { Field } from "./form";
import { Icon } from "./icons";

export type Terms = {
  title: string;
  activity: string;
  startsOn: string;
  endsOn: string;
  expectedTonnes: string;
  buyPerTonne: string;
  sellPerTonne: string;
  shortfallThresholdPct: string;
  priceDropThresholdPct: string;
};
type Defaults = { d?: Partial<Terms> };

export const AgreedFields = ({
  d,
  commodity,
}: Defaults & {
  /** The picker when a transaction is opened. The goods never change afterwards. */ commodity?: React.ReactNode;
}) => (
  <div className="pair">
    <Field wide label="Short title" name="title" defaultValue={d?.title} placeholder="Sesame for export, Kano" />
    {commodity}
    <Field
      label="Agreed volume, in tonnes"
      name="expectedTonnes"
      inputMode="decimal"
      amount="tonnes"
      defaultValue={d?.expectedTonnes}
    />
    <Field
      wide
      as="textarea"
      label="Commercial activity"
      name="activity"
      defaultValue={d?.activity}
      hint="What the business will buy, handle and sell"
    />
    <Field label="Starts" name="startsOn" type="date" defaultValue={d?.startsOn} />
    <Field label="Ends" name="endsOn" type="date" defaultValue={d?.endsOn} />
    <Field
      label="Buying price per tonne, in naira"
      name="buyPerTonne"
      inputMode="numeric"
      amount="perTonne"
      defaultValue={d?.buyPerTonne}
      hint="Optional. Needed to show margins"
    />
    <Field
      label="Planned selling price per tonne"
      name="sellPerTonne"
      inputMode="numeric"
      amount="perTonne"
      defaultValue={d?.sellPerTonne}
      hint="Optional. Needed to show margins"
    />
  </div>
);

export const LimitFields = ({ d }: Defaults) => (
  <div className="pair">
    <Field
      label="Goods short by more than, %"
      name="shortfallThresholdPct"
      inputMode="decimal"
      defaultValue={d?.shortfallThresholdPct ?? "10"}
      hint="Compared with what was due at each count"
    />
    <Field
      label="Market price down by more than, %"
      name="priceDropThresholdPct"
      inputMode="decimal"
      defaultValue={d?.priceDropThresholdPct ?? "10"}
      hint="Over the last 30 days"
    />
  </div>
);

export type MilestoneRow = { key: number; id?: string; title: string; dueOn: string };
export const isBlank = (m: MilestoneRow) => !m.title.trim() && !m.dueOn;
const EXAMPLES = ["Full volume in the warehouse", "Goods sold", "Principal repaid"];

export function MilestoneFields({
  rows,
  onChange,
  from,
  to,
  locked = [],
}: {
  rows: MilestoneRow[];
  onChange: (rows: MilestoneRow[]) => void;
  /** The dates of the agreement, where the form knows them already. The date picker then offers no others. */
  from?: string;
  to?: string;
  /** Already part of a report, so they have to stay. */ locked?: string[];
}) {
  const set = (key: number, part: Partial<MilestoneRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));
  const filled = rows.filter((r) => !isBlank(r));
  return (
    <div className="grid gap-4">
      <ol className="grid gap-4">
        {rows.map((r, i) => {
          const at = filled.indexOf(r),
            stays = !!r.id && locked.includes(r.id),
            removable = rows.length > 1 && !stays;
          return (
            <li
              key={r.key}
              className="grid grid-cols-[minmax(0,1fr)_44px] gap-3 rounded-xl border border-line bg-sunk p-4 sm:grid-cols-[minmax(0,1fr)_170px_44px]"
            >
              <input type="hidden" name="milestoneId" value={r.id ?? ""} />
              <div className="col-span-2 sm:col-span-1">
                <Field
                  label={`Milestone ${i + 1}`}
                  name="milestoneTitle"
                  problem={`milestones.${at}.title`}
                  value={r.title}
                  placeholder={EXAMPLES[i] ?? "What has to happen"}
                  onChange={(e) => set(r.key, { title: e.target.value })}
                  hint={stays ? "Part of a report, so it stays" : undefined}
                />
              </div>
              {/* On a phone the button to remove it sits beside the date, or the date takes the whole row. */}
              <div className={removable ? "" : "col-span-2 sm:col-span-1"}>
                <Field
                  label="Due"
                  name="milestoneDue"
                  type="date"
                  min={from || undefined}
                  max={to || undefined}
                  problem={`milestones.${at}.dueOn`}
                  value={r.dueOn}
                  onChange={(e) => set(r.key, { dueOn: e.target.value })}
                />
              </div>
              {removable && (
                <button
                  type="button"
                  className="grid size-11 place-items-center self-start rounded-xl text-soft hover:bg-line hover:text-risk mt-[27px]"
                  aria-label={`Remove milestone ${i + 1}`}
                  title="Remove"
                  onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
                >
                  <Icon name="trash" size={18} />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="btn second small justify-self-start"
        onClick={() => onChange([...rows, { key: Math.max(0, ...rows.map((r) => r.key)) + 1, title: "", dueOn: "" }])}
      >
        <Icon name="plus" size={18} />
        Add a milestone
      </button>
    </div>
  );
}
