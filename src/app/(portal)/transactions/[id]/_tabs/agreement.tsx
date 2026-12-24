import { Card, Facts, LinkButton } from "@/components/ui";
import { day, naira, pct, tonnesText } from "@/lib/format";
import type { Viewer } from "@/server/access";
import type { TransactionDetail } from "@/server/queries";
import { Readers } from "./readers";

export function AgreementTab({ t, viewer }: { t: TransactionDetail; viewer: Viewer }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <Card
        title="What was agreed"
        action={
          viewer.role === "prudent" && (
            <LinkButton href={`/transactions/${t.id}/edit`} icon="edit" second small>
              Change the agreement
            </LinkButton>
          )
        }
      >
        <p className="prose-width mb-5 whitespace-pre-line">{t.activity}</p>
        <Facts
          items={[
            ["Commodity", t.commodity.name],
            ["Agreed volume", tonnesText(t.expectedTonnes)],
            ["Runs", `${day(t.startsOn)} to ${day(t.endsOn)}`],
            ["Buying price", t.buyPerTonne ? `${naira(t.buyPerTonne)} a tonne` : "Not set"],
            ["Planned selling price", t.sellPerTonne ? `${naira(t.sellPerTonne)} a tonne` : "Not set"],
            ["Alert when goods are short by", `more than ${pct(t.shortfallThresholdPct)}`],
            ["Alert when the price falls by", `more than ${pct(t.priceDropThresholdPct)} in 30 days`],
          ]}
        />
      </Card>
      <div className="grid gap-5">
        <Card title="Milestones">
          <ol className="time">
            {t.milestones.map((m) => (
              <li key={m.id} className={m.done ? "done" : ""}>
                <b className="font-[590]">{m.title}</b>
                <p className="meta">{m.done ? "Confirmed by Prudent" : `Due ${day(m.dueOn)}`}</p>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <Readers t={t} />
        </Card>
      </div>
    </div>
  );
}
