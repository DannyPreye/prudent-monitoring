import { Feed } from "@/components/feed";
import { Card } from "@/components/ui";
import type { TransactionDetail } from "@/server/queries";

export function HistoryTab({ t, staff }: { t: TransactionDetail; staff: boolean }) {
  // Only what is shown leaves the server. The entries also hold the old terms.
  const items = t.history.map(({ id, action, summary, internal, createdAt, actor }) => ({
    id,
    action,
    summary,
    internal,
    createdAt,
    actor,
  }));
  return (
    <Card title="Everything that happened" note="Entries are added, never changed or removed.">
      <Feed items={items} staff={staff} />
    </Card>
  );
}
