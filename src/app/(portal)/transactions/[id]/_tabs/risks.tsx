import { DrawerButton } from "@/components/drawer";
import { AlertForm } from "@/components/forms";
import { EarlySign, RiskItem, riskWords } from "@/components/risk";
import { Card, Empty } from "@/components/ui";
import { day, pct } from "@/lib/format";
import { earlySigns } from "@/lib/signals";
import type { TransactionDetail } from "@/server/queries";

export function RisksTab({ t, staff }: { t: TransactionDetail; staff: boolean }) {
  const open = t.allAlerts.filter((a) => a.status !== "resolved"),
    closed = t.allAlerts.filter((a) => a.status === "resolved"),
    signs = earlySigns(t, t.market);
  const parties = [t.owner.name, ...t.investors.filter((i) => !i.endedAt).map((i) => i.name)];
  const raise = staff && (
    <DrawerButton
      label="Raise an alert"
      icon="plus"
      look="second small"
      intro="For something the automatic checks cannot see. Both parties are shown it straight away."
    >
      <AlertForm transactionId={t.id} />
    </DrawerButton>
  );
  return (
    <div className="grid gap-5">
      <Card
        title={open.length ? riskWords(open.length) : "Open risks"}
        note={`Checked automatically: goods over ${pct(t.shortfallThresholdPct)} short, price down over ${pct(t.priceDropThresholdPct)} in 30 days, a milestone overdue, or money not back by ${day(t.endsOn)}.`}
        action={raise}
        flush
      >
        {open.length ? (
          <div className="rows border-t border-line">
            {open.map((a) => (
              <RiskItem key={a.id} a={a} staff={staff} parties={parties} />
            ))}
          </div>
        ) : (
          <Empty icon="check" title="Nothing is outside the agreed limits" />
        )}
      </Card>
      {signs.length > 0 && (
        <Card title="Worth watching" note="Still inside the agreed limits" flush>
          <div className="rows border-t border-line">
            {signs.map((s) => (
              <EarlySign key={s.key} s={s} />
            ))}
          </div>
        </Card>
      )}
      {closed.length > 0 && (
        <Card title="Closed" flush>
          <div className="rows border-t border-line">
            {closed.map((a) => (
              <RiskItem key={a.id} a={a} staff={false} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
