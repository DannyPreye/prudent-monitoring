import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportForm } from "@/components/report-form";
import { getDb } from "@/db";
import { requirePrudent } from "@/server/auth";
import { getTransaction } from "@/server/queries";

export const metadata = { title: "Write a report" };
export default async function NewReport({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTransaction(getDb(), await requirePrudent(), (await params).id);
  if (!t) notFound();
  return <div style={{ maxWidth: 780 }}><div className="head"><div><p className="small"><Link className="link" href={`/transactions/${t.id}`}>{t.title}</Link></p><h1>Write a report</h1><p>Drafts stay inside Prudent. Nothing reaches {t.owner.name} or the investor until you publish.</p></div></div><div className="sheet"><ReportForm transactionId={t.id} expected={t.expectedTonnes} limit={t.shortfallThresholdPct} milestones={t.milestones} /></div></div>;
}
