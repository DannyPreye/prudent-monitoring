import { notFound } from "next/navigation";
import { ReportForm } from "@/components/report-form";
import { Steps } from "@/components/steps";
import { PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { requirePrudent } from "@/server/auth";
import { getTransaction } from "@/server/queries";

export const metadata = { title: "Write a report" };

export default async function NewReport({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTransaction(getDb(), await requirePrudent(), (await params).id);
  if (!t) notFound();
  const readers = [t.owner.name, ...t.investors.filter((i) => !i.endedAt).map((i) => i.name)].join(" and ");
  return (
    <>
      <PageHead back={{ href: `/transactions/${t.id}`, label: t.title }} title="Write a report" />
      <div className="mb-6">
        <Steps
          label="Progress of this report"
          items={[
            { label: "Draft", note: "Write what you found", state: "now" },
            { label: "Verified", note: "Check it against the evidence", state: "next" },
            { label: "Published", note: `${readers} can see it`, state: "next" },
          ]}
        />
      </div>
      <ReportForm
        transactionId={t.id}
        readers={readers}
        expected={t.expectedTonnes}
        limit={t.shortfallThresholdPct}
        milestones={t.milestones.map(({ id, title, done }) => ({ id, title, done }))}
      />
    </>
  );
}
