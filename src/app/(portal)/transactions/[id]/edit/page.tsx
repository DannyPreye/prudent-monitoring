import { notFound } from "next/navigation";
import { AgreementForm } from "@/components/agreement-form";
import { grouped } from "@/components/amounts";
import { PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { requirePrudent } from "@/server/auth";
import { getTransaction } from "@/server/queries";

export const metadata = { title: "Change the agreement" };

export default async function EditAgreement({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTransaction(getDb(), await requirePrudent(), (await params).id);
  if (!t) notFound();
  const typed = (n: number | null, per = 1) => (n == null ? "" : grouped(String(n / per)));
  return (
    <>
      <PageHead
        back={{ href: `/transactions/${t.id}?tab=agreement`, label: t.title }}
        title="Change the agreement"
        sub={`${t.owner.name}, ${t.commodity.name.toLowerCase()}, ${t.ref}`}
      />
      <AgreementForm
        transactionId={t.id}
        terms={{
          title: t.title,
          activity: t.activity,
          startsOn: t.startsOn,
          endsOn: t.endsOn,
          expectedTonnes: typed(t.expectedTonnes),
          buyPerTonne: typed(t.buyPerTonne, 100),
          sellPerTonne: typed(t.sellPerTonne, 100),
          shortfallThresholdPct: String(t.shortfallThresholdPct),
          priceDropThresholdPct: String(t.priceDropThresholdPct),
        }}
        milestones={t.milestones.map(({ id, title, dueOn }) => ({ id, title, dueOn }))}
        locked={t.reports.flatMap((r) => r.milestones.map((m) => m.id))}
      />
    </>
  );
}
