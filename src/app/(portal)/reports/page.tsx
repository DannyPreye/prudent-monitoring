import { FilterList } from "@/components/filter-list";
import { ReportLine } from "@/components/report-row";
import { Card, Empty, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { plural } from "@/lib/format";
import { requireViewer } from "@/server/auth";
import { listReports } from "@/server/queries";

export const metadata = { title: "Reports" };

export default async function Reports() {
  const v = await requireViewer(),
    staff = v.role === "prudent",
    list = await listReports(getDb(), v);
  const waiting = list.filter((r) => r.status !== "published").length;
  return (
    <>
      <PageHead
        title="Reports"
        sub={
          !staff
            ? "Every report here was checked by Prudent and comes with its evidence."
            : waiting
              ? `${plural(waiting, "report")} ${waiting === 1 ? "is" : "are"} still inside Prudent.`
              : "Everything you have written is published."
        }
      />
      <Card flush>
        {list.length ? (
          <FilterList
            search="Search reports"
            groups={
              staff
                ? [
                    { id: "draft", label: "Drafts" },
                    { id: "verified", label: "To publish" },
                    { id: "published", label: "Published" },
                  ]
                : []
            }
            items={list.map((r) => ({
              key: r.id,
              text: [r.title, r.owner, r.transaction, r.ref, r.commodity, r.location].join(" "),
              groups: [r.status],
              node: <ReportLine r={r} />,
            }))}
          />
        ) : (
          <Empty icon="report" title="No reports yet">
            {staff
              ? "Open a transaction and write the first one after your visit."
              : "Prudent publishes one after each visit. You will find them all here."}
          </Empty>
        )}
      </Card>
    </>
  );
}
