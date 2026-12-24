import { Icon } from "@/components/icons";
import { Initials } from "@/components/ui";
import { day } from "@/lib/format";
import type { TransactionDetail } from "@/server/queries";

/** The rule in plain words: the business owns the record, and the contract decides who else reads it. */
export function Readers({ t, brief }: { t: TransactionDetail; brief?: boolean }) {
  const access = (i: TransactionDetail["investors"][number]) =>
    i.endedAt
      ? `Access ended ${day(i.endedAt)}`
      : `Can read it under contract ${i.contractRef}${brief ? "" : `, since ${day(i.effectiveFrom)}. ${i.outstanding ? "This cannot be withdrawn while money is owed." : "Everything is repaid, so Prudent can end this."}`}`;
  return (
    <>
      <h3 className="mb-3">Who can see this record</h3>
      <ul className="grid gap-3.5">
        <li className="flex items-center gap-3">
          <Initials name={t.owner.name} size={36} />
          <div className="leading-snug">
            <b>{t.owner.name}</b>
            <p className="meta">Owns it</p>
          </div>
        </li>
        {t.investors.map((i) => (
          <li key={i.id} className="flex items-center gap-3">
            <Initials name={i.name} size={36} />
            <div className="min-w-0 leading-snug">
              <b>{i.name}</b>
              <p className="meta">{access(i)}</p>
            </div>
          </li>
        ))}
        <li className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-green text-white" aria-hidden>
            <Icon name="shield" size={18} />
          </span>
          <div className="leading-snug">
            <b>Prudent</b>
            <p className="meta">Collects, checks and publishes it</p>
          </div>
        </li>
      </ul>
    </>
  );
}
