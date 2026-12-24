import { FilterList } from "@/components/filter-list";
import { TransactionRow } from "@/components/transaction";
import { Card, Empty, LinkButton, PageHead } from "@/components/ui";
import { naira, plural } from "@/lib/format";
import { health } from "@/lib/signals";
import { requireViewer } from "@/server/auth";
import { myTransactions } from "@/server/queries";

export const metadata = { title: "Transactions" };

export default async function Transactions() {
  const v = await requireViewer(),
    list = await myTransactions(),
    staff = v.role === "prudent";
  const out = list.reduce((n, t) => n + t.outstanding, 0);
  const open = staff && (
    <LinkButton href="/transactions/new" icon="plus">
      Open a transaction
    </LinkButton>
  );
  return (
    <>
      <PageHead
        title="Transactions"
        sub={list.length ? `${plural(list.length, "transaction")}, with ${naira(out)} outstanding.` : undefined}
        actions={
          open ||
          (list.length > 0 && (
            <LinkButton href="/activity" icon="history" second>
              See all activity
            </LinkButton>
          ))
        }
      />
      <Card flush>
        {list.length ? (
          <FilterList
            search="Search transactions"
            groups={[
              { id: "risk", label: "Needs attention" },
              { id: "ok", label: "Within limits" },
              { id: "repaid", label: "Repaid" },
            ]}
            items={list.map((t) => ({
              key: t.id,
              text: [t.owner.name, t.title, t.ref, t.commodity.name, ...t.investors.map((i) => i.name)].join(" "),
              groups: [t.alerts.length ? "risk" : health(t) === "repaid" ? "repaid" : "ok"],
              node: <TransactionRow t={t} staff={staff} own={v.role === "investee"} />,
            }))}
          />
        ) : (
          <Empty icon="box" title="No transactions yet" action={open}>
            {staff
              ? "Open the first one to start monitoring."
              : "Prudent opens a record for each contract. Yours will appear here."}
          </Empty>
        )}
      </Card>
    </>
  );
}
