import { DrawerButton } from "@/components/drawer";
import { ActionForm } from "@/components/form";
import { InvestorForm, type Option } from "@/components/forms";
import { MoneyMeter } from "@/components/progress";
import { Card, Empty, Facts } from "@/components/ui";
import { day, naira, nairaFull } from "@/lib/format";
import { endMandate } from "@/server/actions";
import type { Viewer } from "@/server/access";
import type { TransactionDetail } from "@/server/queries";

export function MoneyTab({
  t,
  viewer,
  newInvestors,
}: {
  t: TransactionDetail;
  viewer: Viewer;
  newInvestors: Option[];
}) {
  const staff = viewer.role === "prudent",
    several = t.investors.length > 1,
    name = new Map(t.investors.map((i) => [i.id, i.name]));
  return (
    <div className="grid gap-5">
      <div className={`grid gap-5 ${several ? "lg:grid-cols-2" : ""}`}>
        {t.investors.map((i) => (
          <Card
            key={i.id}
            title={i.name}
            note={`Contract ${i.contractRef}, since ${day(i.effectiveFrom)}`}
            action={
              staff &&
              !i.endedAt &&
              !i.outstanding && (
                <DrawerButton
                  label="End access"
                  icon="lock"
                  look="second small"
                  title={`End access for ${i.name}?`}
                  intro="The contract is fully repaid, so they no longer need to see this record. They will lose access straight away."
                >
                  <ActionForm action={endMandate} submit="Yes, end access">
                    <input type="hidden" name="id" value={i.id} />
                  </ActionForm>
                </DrawerButton>
              )
            }
          >
            <p className="mb-5">
              <span className="figure text-[2.25rem]">{naira(i.outstanding)}</span>{" "}
              <span className="text-soft">{viewer.role === "investee" ? "left to repay" : "outstanding"}</span>
            </p>
            <MoneyMeter
              t={i}
              note={
                i.endedAt
                  ? `Repaid in full. Access ended ${day(i.endedAt)}.`
                  : i.outstanding
                    ? undefined
                    : "Repaid in full"
              }
            />
          </Card>
        ))}
      </div>
      {several && (
        <Card title="Together">
          <Facts
            items={[
              ["Deployed", naira(t.principal)],
              ["Repaid", naira(t.repaid)],
              ["Outstanding", naira(t.outstanding)],
            ]}
          />
        </Card>
      )}
      <Card
        title="Repayments"
        note="Principal only"
        flush
        action={
          staff &&
          newInvestors.length > 0 && (
            <DrawerButton
              label="Add an investor"
              icon="plus"
              look="second small"
              title="Add another investor"
              intro={<>They can see this record as soon as you add them. Investors never see each other’s terms.</>}
            >
              <InvestorForm transactionId={t.id} investors={newInvestors} startsOn={t.startsOn} />
            </DrawerButton>
          )
        }
      >
        {t.repayments.length ? (
          <ul className="rows border-t border-line">
            {t.repayments.map((r) => (
              <li key={r.id} className="flex items-baseline justify-between gap-5 px-5 py-3.5 sm:px-6">
                <div>
                  <b>{day(r.paidOn)}</b>
                  <p className="meta [overflow-wrap:anywhere]">
                    Reference {r.reference}
                    {several && `, to ${name.get(r.mandateId)}`}
                  </p>
                </div>
                <b className="tabular-nums">{nairaFull(r.amount)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon="money" title="No repayments yet">
            Prudent records each one with its bank reference.
          </Empty>
        )}
      </Card>
    </div>
  );
}
