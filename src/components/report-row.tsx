import Link from "next/link";
import { shortfallPct } from "@/lib/calc";
import { day, pct, plural, tonnesText } from "@/lib/format";
import type { ReportRow as Row } from "@/server/read";
import { Emblem } from "./emblem";
import { Icon } from "./icons";
import { ReportChip } from "./status";

type R = Pick<
  Row,
  | "id"
  | "title"
  | "status"
  | "version"
  | "visitedOn"
  | "location"
  | "tonnes"
  | "due"
  | "expected"
  | "limit"
  | "files"
  | "transactionId"
> &
  Partial<Pick<Row, "owner" | "slug">>;

/** A report in a list. Shows the commodity and business only where a list mixes several. */
export function ReportLine({ r }: { r: R }) {
  const due = r.due ?? r.expected,
    short = r.tonnes == null ? 0 : shortfallPct(due, r.tonnes);
  return (
    <article className="opens flex items-start gap-3.5 px-5 py-4 sm:px-6">
      {r.slug ? (
        <Emblem slug={r.slug} />
      ) : (
        <span className="tile" aria-hidden>
          <Icon name="report" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <h3>
            <Link className="cover" href={`/transactions/${r.transactionId}/reports/${r.id}`}>
              {r.title}
            </Link>
          </h3>
          <ReportChip status={r.status} />
        </div>
        <p className="meta mt-0.5">
          {r.owner && `${r.owner}. `}Visited {day(r.visitedOn)}, {r.location}
          {r.version > 1 ? `. Version ${r.version}` : ""}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {r.tonnes != null && (
            <span>
              <b>{tonnesText(r.tonnes)} counted</b>
              {short ? (
                <span className={short > r.limit ? "text-risk" : "text-soft"}>
                  , {pct(short)} short of {tonnesText(due)} due
                </span>
              ) : (
                <span className="text-soft">, on plan</span>
              )}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-soft">
            <Icon name="file" size={15} />
            {r.files ? plural(r.files, "file") : "No evidence yet"}
          </span>
        </p>
      </div>
      <Icon name="right" size={18} className="mt-3 text-faint" />
    </article>
  );
}
