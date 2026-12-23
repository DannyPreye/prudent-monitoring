import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Field } from "@/components/form";
import { ReportTag } from "@/components/marks";
import { ReportForm } from "@/components/report-form";
import { getDb } from "@/db";
import { procurementRisk } from "@/lib/calc";
import { day, pct, tonnesText, when } from "@/lib/format";
import { amendReport, publishReport, removeEvidence, returnToDraft, verifyReport } from "@/server/actions";
import { requireViewer } from "@/server/auth";
import { getTransaction } from "@/server/queries";

export const metadata = { title: "Report" };
export default async function ReportPage({ params }: { params: Promise<{ id: string; reportId: string }> }) {
  const v = await requireViewer(), { id, reportId } = await params;
  const t = await getTransaction(getDb(), v, id), r = t?.reports.find((x) => x.id === reportId);
  if (!t || !r) notFound();
  const staff = v.role === "prudent", draft = r.status === "draft", versions = t.reports.filter((x) => x.seriesId === r.seriesId).sort((a, b) => b.version - a.version);
  const due = r.tonnesDueByVisit ?? t.expectedTonnes, risk = r.tonnesToDate != null ? procurementRisk(due, r.tonnesToDate, t.shortfallThresholdPct) : null;
  const investors = t.investors.map((i) => i.name).join(" and ");
  return (
    <>
      <div className="head"><div><p className="small"><Link className="link" href={`/transactions/${t.id}`}>{t.title}</Link></p><h1>{r.title}</h1><p><ReportTag status={r.status} /> Version {r.version}, visited {day(r.visitedOn)}</p></div></div>
      {r.status === "superseded" && <p className="say bad" style={{ marginBottom: "1.5rem", maxWidth: "none" }}>A newer version replaced this report. It is kept so the change can be traced.</p>}
      <div className="split">
        <div>
          <section className="sheet">{staff && draft ? <><h2>Edit the draft</h2><ReportForm transactionId={t.id} expected={t.expectedTonnes} limit={t.shortfallThresholdPct} milestones={t.milestones} report={{ ...r, milestoneIds: r.milestones.map((m) => m.id) }} /></> : <div className="stack">
            {r.tonnesToDate != null && <p style={{ fontSize: "1.375rem", fontWeight: 640, lineHeight: 1.3 }}>{tonnesText(r.tonnesToDate)} counted, against {tonnesText(due)} due.{risk ? ` That is ${pct(risk.pct)} short.` : ""}</p>}
            <div><h2>What we found</h2><p style={{ marginTop: ".5rem", whiteSpace: "pre-line" }}>{r.findings}</p></div>
            <p className="soft">{r.location}</p>
            {r.milestones.length > 0 && <div><h2>Milestones confirmed</h2><ol className="time" style={{ marginTop: ".7rem" }}>{r.milestones.map((m) => <li key={m.id} className="solid"><span>{m.title}</span></li>)}</ol></div>}
          </div>}</section>
          <section className="sheet"><h2>Evidence</h2>{r.evidence.length ? <div className="rows">{r.evidence.map((e) => <div key={e.id} className="between"><div className="min-w-0"><a className="link" href={`/evidence/${e.id}`} target="_blank" rel="noreferrer" style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{e.name}</a><p className="small soft" title={`SHA-256 ${e.sha256}`}>{Math.max(1, Math.round(e.size / 1024))} KB, fingerprint {e.sha256.slice(0, 12)}</p>{/* eslint-disable-next-line @next/next/no-img-element -- private file, must not pass through the image cache */}
{e.mime.startsWith("image/") && <img src={`/evidence/${e.id}`} alt={`Evidence: ${e.name}`} style={{ maxHeight: 220, marginTop: ".6rem" }} />}</div>{staff && draft && <ActionForm action={removeEvidence} submit="Remove" quiet slim className=""><input type="hidden" name="id" value={e.id} /></ActionForm>}</div>)}</div> : <p className="empty">No files yet. A report needs at least one before it can be verified.</p>}</section>
        </div>
        <aside>
          {staff && r.status !== "superseded" && <section className="sheet"><h2>{draft ? "Next: verify" : r.status === "verified" ? "Next: publish" : "Change something"}</h2>
            {draft && <ActionForm action={verifyReport} submit="Verify this report"><input type="hidden" name="id" value={r.id} /><p className="small">Save your edits first. Verifying confirms the evidence supports the findings, and locks the report.</p></ActionForm>}
            {r.status === "verified" && <div className="form"><ActionForm action={publishReport} submit="Publish to both parties"><input type="hidden" name="id" value={r.id} /><p className="small">{t.owner.name} and {investors} will see this report and its files. {risk ? <b>It will raise an alert: {pct(risk.pct)} short.</b> : "It will not raise a volume alert."}</p></ActionForm><ActionForm action={returnToDraft} submit="Back to draft" quiet slim><input type="hidden" name="id" value={r.id} /></ActionForm></div>}
            {r.status === "published" && <ActionForm action={amendReport} submit="Start an amendment" quiet><input type="hidden" name="id" value={r.id} /><input type="hidden" name="transactionId" value={t.id} /><p className="small">Published reports are never edited. An amendment becomes version {r.version + 1} and this one stays on record.</p><Field label="Why it needs changing" name="reason" /></ActionForm>}
          </section>}
          <section className="sheet"><h2>Record of this report</h2><ol className="time">
            <li className="solid"><div>Drafted by {r.createdByName}<p className="small soft">{when(r.createdAt)}</p></div></li>
            <li className={r.verifiedAt ? "solid" : ""}><div>{r.verifiedAt ? `Verified by ${r.verifiedByName}` : "Not verified yet"}{r.verifiedAt && <p className="small soft">{when(r.verifiedAt)}</p>}</div></li>
            <li className={r.publishedAt ? "solid" : ""}><div>{r.publishedAt ? `Published by ${r.publishedByName}` : "Not published yet"}{r.publishedAt && <p className="small soft">{when(r.publishedAt)}</p>}</div></li>
          </ol>{r.amendmentReason && <p className="advice small"><b>Why version {r.version}:</b> {r.amendmentReason}</p>}</section>
          {versions.length > 1 && <section className="sheet"><h2>Versions</h2><div className="rows">{versions.map((x) => <div key={x.id} className="between">{x.id === r.id ? <b>Version {x.version}</b> : <Link className="link" href={`/transactions/${t.id}/reports/${x.id}`}>Version {x.version}</Link>}<ReportTag status={x.status} /></div>)}</div></section>}
        </aside>
      </div>
    </>
  );
}
