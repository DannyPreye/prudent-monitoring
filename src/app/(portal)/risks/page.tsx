import { EarlySign, RiskItem, riskWords } from "@/components/risk";
import { Card, Empty, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { plural } from "@/lib/format";
import { concentration, earlySigns } from "@/lib/signals";
import { requireViewer } from "@/server/auth";
import { listMarkets, listRisks, myTransactions } from "@/server/queries";

export const metadata = { title: "Risks" };

export default async function Risks() {
  const v = await requireViewer(),
    staff = v.role === "prudent",
    db = getDb(),
    list = await myTransactions();
  const [risks, markets] = await Promise.all([listRisks(db, v), listMarkets(db, v, list)]);
  const open = risks.filter((r) => r.status !== "resolved"),
    closed = risks.filter((r) => r.status === "resolved"),
    heavy = v.role === "investor" ? concentration(list) : null;
  const signs = [
    ...(heavy ? [{ s: heavy, about: undefined }] : []),
    ...list.flatMap((t) =>
      earlySigns(
        t,
        markets.find((m) => m.commodity.id === t.commodityId),
      ).map((s) => ({ s, about: { href: `/transactions/${t.id}`, label: `${t.owner.name}, ${t.title}` } })),
    ),
  ];
  const partiesTo = (id: string) => {
    const t = list.find((x) => x.id === id);
    return t ? [t.owner.name, ...t.investors.filter((i) => !i.endedAt).map((i) => i.name)] : [];
  };
  return (
    <>
      <PageHead
        title="Risks"
        sub={
          signs.length
            ? `${riskWords(open.length)}, and ${plural(signs.length, "early sign")} to watch.`
            : `${riskWords(open.length)}.`
        }
      />
      <div className="grid gap-5">
        <Card title="Outside the agreed limits" flush>
          {open.length ? (
            <div className="rows border-t border-line">
              {open.map((a) => (
                <RiskItem key={a.id} a={a} staff={staff} parties={partiesTo(a.transactionId)} linked />
              ))}
            </div>
          ) : (
            <Empty icon="check" title="Nothing is outside the agreed limits">
              Goods, prices and deadlines are checked each time a report is published and every day when prices come in.
            </Empty>
          )}
        </Card>
        {signs.length > 0 && (
          <Card title="Early signs" note="Still inside the limits. Nobody has to act yet." flush>
            <div className="rows border-t border-line">
              {signs.map(({ s, about }) => (
                <EarlySign key={s.key} s={s} about={about} />
              ))}
            </div>
          </Card>
        )}
        {closed.length > 0 && (
          <Card title="Closed" flush>
            <div className="rows border-t border-line">
              {closed.map((a) => (
                <RiskItem key={a.id} a={a} staff={false} linked />
              ))}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
