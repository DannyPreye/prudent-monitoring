import Link from "next/link";
import { notFound } from "next/navigation";
import { DrawerButton } from "@/components/drawer";
import { EvidenceTiles } from "@/components/evidence";
import { ActionForm, Field } from "@/components/form";
import { Icon } from "@/components/icons";
import { ReportForm } from "@/components/report-form";
import { Stack, StackKey } from "@/components/stack";
import { ReportChip } from "@/components/status";
import { Steps, type Step } from "@/components/steps";
import { ToastOnLoad } from "@/components/toaster";
import { Card, Empty, Notice, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { procurementRisk } from "@/lib/calc";
import { day, pct, tonnesText, when } from "@/lib/format";
import { amendReport, publishReport, returnToDraft } from "@/server/actions";
import { requireViewer } from "@/server/auth";
import { getTransaction, type TransactionDetail } from "@/server/queries";

export const metadata = { title: "Report" };
type Report = TransactionDetail["reports"][number];

/** Who moved the report through each stage, and when. */
function stages(r: Report, readers: string): Step[] {
  const by = (name: string | null, at: Date | null) =>
    at ? (
      <>
        {name}
        <br />
        {when(at)}
      </>
    ) : null;
  return [
    { label: "Draft", note: by(r.createdByName, r.createdAt), state: r.status === "draft" ? "now" : "done" },
    {
      label: "Verified",
      note: by(r.verifiedByName, r.verifiedAt) ?? "Check it against the evidence",
      state: r.verifiedAt ? "done" : "next",
    },
    {
      label: "Published",
      note: by(r.publishedByName, r.publishedAt) ?? `${readers} will see it`,
      state: r.publishedAt ? "done" : r.status === "verified" ? "now" : "next",
    },
  ];
}

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; reportId: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const v = await requireViewer(),
    { id, reportId } = await params,
    { saved } = await searchParams;
  const t = await getTransaction(getDb(), v, id),
    r = t?.reports.find((x) => x.id === reportId);
  if (!t || !r) notFound();
  const staff = v.role === "prudent",
    readers = [t.owner.name, ...t.investors.filter((i) => !i.endedAt).map((i) => i.name)].join(" and ");
  const versions = t.reports.filter((x) => x.seriesId === r.seriesId).sort((a, b) => b.version - a.version),
    newer = versions.find((x) => x.status === "published" && x.version > r.version);
  const due = r.tonnesDueByVisit ?? t.expectedTonnes,
    risk = r.tonnesToDate != null ? procurementRisk(due, r.tonnesToDate, t.shortfallThresholdPct) : null;
  const goods = { expectedTonnes: t.expectedTonnes, verifiedTonnes: r.tonnesToDate, dueTonnes: due };
  return (
    <>
      {saved === "draft" && (
        <ToastOnLoad param="saved" message="Draft saved. Check it against the evidence, then verify it." />
      )}
      {saved === "verified" && (
        <ToastOnLoad param="saved" message="Verified and locked. Publish it when you are ready." />
      )}
      <PageHead
        back={{ href: `/transactions/${t.id}?tab=reports`, label: t.title }}
        title={r.title}
        sub={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span>
              Visited {day(r.visitedOn)}, {r.location}
              {r.version > 1 ? `. Version ${r.version}` : ""}
            </span>
            <ReportChip status={r.status} />
          </span>
        }
        actions={
          staff &&
          r.status === "published" && (
            <DrawerButton
              label="Amend this report"
              icon="edit"
              look="second"
              intro={
                <>
                  A published report is never edited. An amendment becomes version {r.version + 1}, and this one stays
                  on record.
                </>
              }
            >
              <ActionForm action={amendReport} submit="Start the amendment">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="transactionId" value={t.id} />
                <Field
                  label="Why it needs changing"
                  name="reason"
                  hint="Both parties see this reason once the new version is published."
                />
              </ActionForm>
            </DrawerButton>
          )
        }
      />
      {r.status === "superseded" && (
        <Notice
          tone="wait"
          icon="history"
          title="A newer version replaced this report"
          action={
            newer && (
              <Link className="btn second" href={`/transactions/${t.id}/reports/${newer.id}`}>
                Open version {newer.version}
              </Link>
            )
          }
        >
          It is kept so that every change can be traced.
        </Notice>
      )}
      <div className="mb-6">
        <Steps label="Progress of this report" items={stages(r, readers)} />
      </div>
      {r.amendmentReason && (
        <Notice tone="plain" icon="edit" title={`Why there is a version ${r.version}`}>
          {r.amendmentReason}
        </Notice>
      )}

      {staff && r.status === "draft" ? (
        <ReportForm
          key={r.id}
          attached={r.evidence.length}
          transactionId={t.id}
          readers={readers}
          expected={t.expectedTonnes}
          limit={t.shortfallThresholdPct}
          milestones={t.milestones.map((m) => ({ id: m.id, title: m.title, done: m.done }))}
          report={{
            id: r.id,
            title: r.title,
            visitedOn: r.visitedOn,
            location: r.location,
            findings: r.findings,
            tonnesToDate: r.tonnesToDate,
            tonnesDueByVisit: r.tonnesDueByVisit,
            milestoneIds: r.milestones.map((m) => m.id),
          }}
        >
          {r.evidence.length > 0 && <EvidenceTiles files={r.evidence} removable />}
        </ReportForm>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="grid gap-5">
            {r.tonnesToDate != null && (
              <Card title="What was counted">
                <p>
                  <span className="figure text-[2.25rem]">{tonnesText(r.tonnesToDate)}</span>{" "}
                  <span className="text-soft">counted, against {tonnesText(due)} due</span>
                </p>
                <p className={`mt-1 mb-5 ${risk ? "font-[590] text-risk" : "text-soft"}`}>
                  {risk
                    ? `${pct(risk.pct)} short, over the agreed ${pct(t.shortfallThresholdPct)} limit`
                    : "Within the agreed limit"}
                </p>
                <Stack goods={goods} />
                <div className="mt-4">
                  <StackKey goods={goods} />
                </div>
              </Card>
            )}
            <Card title="Findings">
              <p className="prose-width text-base whitespace-pre-line">{r.findings}</p>
            </Card>
            <Card title="Evidence">
              {r.evidence.length ? (
                <EvidenceTiles files={r.evidence} />
              ) : (
                <Empty icon="file" title="No files are attached" />
              )}
            </Card>
          </div>
          <div className="grid gap-5">
            {r.milestones.length > 0 && (
              <Card title="Milestones confirmed">
                <ol className="time">
                  {r.milestones.map((m) => (
                    <li key={m.id} className="done">
                      {m.title}
                    </li>
                  ))}
                </ol>
              </Card>
            )}
            {versions.length > 1 && (
              <Card title="Versions">
                <ul className="rows">
                  {versions.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      {x.id === r.id ? (
                        <b>Version {x.version}</b>
                      ) : (
                        <Link className="link" href={`/transactions/${t.id}/reports/${x.id}`}>
                          Version {x.version}
                        </Link>
                      )}
                      <ReportChip status={x.status} />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {r.status !== "verified" && (
              <Card title="How this was checked">
                <p className="text-soft">
                  Prudent wrote this report after a visit, checked it against the evidence, and locked it before
                  publishing. {t.owner.name} cannot write or change it.
                </p>
              </Card>
            )}
            {staff && r.status === "verified" && (
              <Card title="When you publish">
                <p>{readers} will see this report and its files, and the figures will update.</p>
                <p className={`say mt-4 ${risk ? "bad" : ""}`}>
                  <Icon name={risk ? "alert" : "check"} size={18} className="mt-0.5" />
                  {risk ? `It will raise an alert: ${pct(risk.pct)} short.` : "It will not raise a volume alert."}
                </p>
              </Card>
            )}
          </div>
        </div>
      )}
      {staff && r.status === "verified" && (
        <div className="bar">
          <p className="meta min-w-0 flex-1 basis-64 max-sm:hidden">
            Locked. Send it back to draft if something is wrong.
          </p>
          <ActionForm action={returnToDraft} submit="Back to draft" look="second" className="contents">
            <input type="hidden" name="id" value={r.id} />
          </ActionForm>
          <ActionForm action={publishReport} submit="Publish to both parties" icon="send" className="contents">
            <input type="hidden" name="id" value={r.id} />
          </ActionForm>
        </div>
      )}
    </>
  );
}
