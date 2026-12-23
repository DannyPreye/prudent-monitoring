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
  return <><div className="head"><div><p className="small"><Link className="link" href={`/transactions/${t.id}`}>{t.title}</Link></p><h1>Write a report</h1><p>Drafts stay inside Prudent. Nothing reaches {t.owner.name} or the investor until you publish.</p></div></div><div className="split"><div className="sheet"><ReportForm transactionId={t.id} expected={t.expectedTonnes} limit={t.shortfallThresholdPct} milestones={t.milestones} /></div><aside className="sheet"><h2>What happens next</h2><ol className="time"><li className="solid"><div>Save a draft<p className="small soft">Only Prudent sees it</p></div></li><li><div>Check it and verify<p className="small soft">This locks the report</p></div></li><li><div>Publish<p className="small soft">Both parties see it, and the figures update</p></div></li></ol></aside></div></>;
}
