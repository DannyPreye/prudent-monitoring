import Link from "next/link";
import { day, naira, tonnesText } from "@/lib/format";
import { health } from "@/lib/signals";
import type { TransactionSummary } from "@/server/read";
import { Emblem } from "./emblem";
import { GoodsMeter, isLate, MoneyMeter, NextMilestone } from "./progress";
import { countNote, Stack } from "./stack";
import { HealthChip } from "./status";

type T = TransactionSummary;
const backers = (t: T) => t.investors.map((i) => i.name).join(" and ");

/** One line per transaction, for lists that people scan. */
export function TransactionRow({ t, staff, own }: { t: T; staff?: boolean; own?: boolean }) {
  return (
    <article className="opens @container px-5 py-4.5 sm:px-6">
      <div className="grid gap-x-8 gap-y-4 @xl:grid-cols-2 @4xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_148px] @4xl:items-center">
        <div className="flex min-w-0 items-start gap-3.5 @md:items-center @xl:@max-4xl:col-span-2">
          <Emblem slug={t.commodity.slug} />
          <div className="min-w-0 flex-1">
            <h3>
              <Link className="cover" href={`/transactions/${t.id}`}>
                {own ? t.title : t.owner.name}
              </Link>
            </h3>
            <p className="meta">
              <span className="whitespace-nowrap">{t.ref}</span>, {t.commodity.name.toLowerCase()}
              {staff && `, financed by ${backers(t)}`}
            </p>
            <p className="mt-2 @md:hidden">
              <HealthChip is={health(t)} />
            </p>
          </div>
          <span className="hidden @md:block @4xl:hidden">
            <HealthChip is={health(t)} />
          </span>
        </div>
        <GoodsMeter t={t} />
        <MoneyMeter
          t={t}
          bad={isLate(t)}
          note={
            t.outstanding ? `${naira(t.outstanding)} ${isLate(t) ? "overdue" : "outstanding"}` : "Nothing outstanding"
          }
        />
        <p className="hidden text-right @4xl:block">
          <HealthChip is={health(t)} />
        </p>
      </div>
    </article>
  );
}

/** The same transaction with its picture, for people who only have a few. */
export function TransactionCard({ t }: { t: T }) {
  return (
    <article className="card opens flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <Emblem slug={t.commodity.slug} size={48} />
        <div className="min-w-0 flex-1 basis-40">
          <h3 className="text-[1.0625rem]">
            <Link className="cover" href={`/transactions/${t.id}`}>
              {t.owner.name}
            </Link>
          </h3>
          <p className="meta">{t.title}</p>
        </div>
        <HealthChip is={health(t)} />
      </div>
      <div>
        <Stack goods={t} small still />
        <p className="mt-3">
          <b>{tonnesText(t.verifiedTonnes ?? 0)} counted</b>{" "}
          <span className="text-soft">
            of {tonnesText(t.expectedTonnes)}. {countNote(t)}.
          </span>
        </p>
      </div>
      <MoneyMeter
        t={t}
        bad={isLate(t)}
        note={
          isLate(t)
            ? `${naira(t.outstanding)} overdue since ${day(t.endsOn)}`
            : t.outstanding
              ? `${naira(t.outstanding)} outstanding, ends ${day(t.endsOn)}`
              : "Fully repaid"
        }
      />
      <p className="meta mt-auto border-t border-line pt-4">
        <NextMilestone t={t} />
      </p>
    </article>
  );
}
