import { FeedEntry } from "@/components/feed";
import { FilterList } from "@/components/filter-list";
import { Card, Empty, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { requirePrudent } from "@/server/auth";
import { listActivity } from "@/server/queries";

export const metadata = { title: "Activity" };
const GROUPS = [
  { id: "records", label: "Transactions", starts: ["transaction", "agreement", "investor", "access"] },
  { id: "reports", label: "Reports", starts: ["report", "evidence"] },
  { id: "money", label: "Repayments", starts: ["repayment"] },
  { id: "risks", label: "Risks", starts: ["alert", "recommendation"] },
  { id: "accounts", label: "Businesses and accounts", starts: ["profile", "account"] },
  { id: "prices", label: "Prices", starts: ["price", "commodity"] },
];

export default async function Activity() {
  const v = await requirePrudent(), list = await listActivity(getDb(), v, 200);
  return (
    <>
      <PageHead title="Activity" sub="Who did what, and when. Entries are added, never changed or removed." />
      <Card flush>
        {list.length ? (
          <FilterList search="Search the history" groups={GROUPS.map(({ id, label }) => ({ id, label }))}
            items={list.map((h) => ({ key: h.id, text: [h.summary, h.actor, h.transaction].join(" "), groups: GROUPS.filter((g) => g.starts.some((x) => h.action.startsWith(x))).map((g) => g.id), node: <div className="px-5 py-3.5 sm:px-6"><FeedEntry h={h} linked staff /></div> }))} />
        ) : <Empty icon="history" title="Nothing has happened yet" />}
      </Card>
    </>
  );
}
