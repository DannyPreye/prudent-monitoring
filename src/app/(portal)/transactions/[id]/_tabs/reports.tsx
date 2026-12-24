import { ReportLine } from "@/components/report-row";
import { Card, Empty, LinkButton } from "@/components/ui";
import type { TransactionDetail } from "@/server/queries";

export const asLine = (t: TransactionDetail, r: TransactionDetail["reports"][number]) => ({
  id: r.id,
  title: r.title,
  status: r.status,
  version: r.version,
  visitedOn: r.visitedOn,
  location: r.location,
  tonnes: r.tonnesToDate,
  due: r.tonnesDueByVisit,
  expected: t.expectedTonnes,
  limit: t.shortfallThresholdPct,
  files: r.evidence.length,
  transactionId: t.id,
});

export function ReportsTab({ t, staff }: { t: TransactionDetail; staff: boolean }) {
  const write = staff && (
    <LinkButton href={`/transactions/${t.id}/reports/new`} icon="edit" small>
      Write a report
    </LinkButton>
  );
  return (
    <Card
      title="Monitoring reports"
      note={
        staff
          ? "Drafts and verified reports stay inside Prudent until you publish them."
          : "Each one was checked by Prudent before it was published."
      }
      action={t.reports.length > 0 && write}
      flush
    >
      {t.reports.length ? (
        <div className="rows border-t border-line">
          {t.reports.map((r) => (
            <ReportLine key={r.id} r={asLine(t, r)} />
          ))}
        </div>
      ) : (
        <Empty icon="report" title="No reports yet" action={write}>
          {staff
            ? "Write the first one after your next visit."
            : "Prudent has not published a report on this transaction yet."}
        </Empty>
      )}
    </Card>
  );
}
