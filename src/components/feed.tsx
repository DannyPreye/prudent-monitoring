import Link from "next/link";
import { when } from "@/lib/format";
import type { ActivityRow } from "@/server/read";
import { Icon, type IconName } from "./icons";

const LOOK: [start: string, icon: IconName, tone: string][] = [
  ["report.published", "report", "bg-wash text-green"],
  ["report.amended", "report", "bg-wash text-green"],
  ["report.verified", "shield", "bg-canvas text-soft"],
  ["report", "edit", "bg-canvas text-soft"],
  ["repayment", "money", "bg-wash text-green"],
  ["alert.raised", "alert", "bg-risk-wash text-risk"],
  ["alert.reopened", "alert", "bg-risk-wash text-risk"],
  ["alert", "check", "bg-wash text-green"],
  ["recommendation", "advice", "bg-amber-wash text-amber"],
  ["investor", "users", "bg-canvas text-soft"],
  ["access", "lock", "bg-canvas text-soft"],
  ["agreement", "edit", "bg-canvas text-soft"],
  ["transaction", "box", "bg-canvas text-soft"],
  ["price", "chart", "bg-canvas text-soft"],
  ["commodity", "box", "bg-canvas text-soft"],
  ["evidence", "file", "bg-canvas text-soft"],
  ["profile", "building", "bg-canvas text-soft"],
  ["account", "users", "bg-canvas text-soft"],
];
export type FeedItem = Pick<ActivityRow, "id" | "action" | "summary" | "internal" | "createdAt"> & {
  actor: string | null;
  transactionId?: string | null;
  transaction?: string | null;
};

/** What happened, who did it and when. */
export function FeedEntry({
  h,
  linked,
  staff,
}: {
  h: FeedItem;
  /** Names the transaction, for lists that mix several. */ linked?: boolean;
  staff?: boolean;
}) {
  const [, icon, tone] = LOOK.find(([start]) => h.action.startsWith(start)) ?? [
    "",
    "info" as const,
    "bg-canvas text-soft",
  ];
  return (
    <div className="flex gap-3.5">
      <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px] ${tone}`} aria-hidden>
        <Icon name={icon} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="prose-width [overflow-wrap:anywhere]">{/[.!?]$/.test(h.summary) ? h.summary : `${h.summary}.`}</p>
        <p className="meta mt-0.5">
          {linked && h.transactionId && (
            <>
              <Link className="link" href={`/transactions/${h.transactionId}`}>
                {h.transaction}
              </Link>
              .{" "}
            </>
          )}
          {h.actor ?? "Prudent’s system"}, {when(h.createdAt)}
          {staff && h.internal && (
            <span className="ml-2 inline-flex items-center gap-1 align-middle text-faint">
              <Icon name="lock" size={12} />
              Only Prudent sees this
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

/** Newest first. */
export const Feed = ({ items, staff }: { items: FeedItem[]; staff?: boolean }) => (
  <ol className="rows">
    {items.map((h) => (
      <li key={h.id} className="py-3.5 first:pt-0 last:pb-0">
        <FeedEntry h={h} staff={staff} />
      </li>
    ))}
  </ol>
);
