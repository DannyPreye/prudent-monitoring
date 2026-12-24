import { Icon } from "./icons";

export type Step = { label: string; note?: React.ReactNode; state: "done" | "missed" | "now" | "next" };

/** Where something is in a short, fixed order: a report on its way out, or a form with several pages. */
export function Steps({ items, label }: { items: Step[]; label: string }) {
  return (
    <ol
      aria-label={label}
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((s, i) => (
        <li key={s.label} aria-current={s.state === "now" ? "step" : undefined} className="min-w-0">
          <i
            className={`block h-1.5 rounded-full ${s.state === "done" ? "bg-green" : s.state === "now" ? "bg-sun" : "bg-line-strong"}`}
            aria-hidden
          />
          <span className={`mt-2.5 flex items-center gap-2 leading-tight ${s.state === "next" ? "text-soft" : ""}`}>
            <span
              className={`hidden size-[22px] shrink-0 place-items-center rounded-full text-xs font-[680] sm:grid ${{ done: "bg-green text-white", missed: "bg-amber-wash text-amber", now: "bg-sun", next: "bg-line" }[s.state]}`}
              aria-hidden
            >
              {s.state === "done" || s.state === "missed" ? (
                <Icon name={s.state === "done" ? "check" : "alert"} size={13} />
              ) : (
                i + 1
              )}
            </span>
            <span className={`text-sm sm:text-[0.9375rem] ${s.state === "now" ? "font-[640]" : "font-[570]"}`}>
              {s.label}
              {s.state === "done" && <span className="sr-only">, done</span>}
              {s.state === "missed" && <span className="sr-only">, not done</span>}
            </span>
          </span>
          {s.note && <span className="meta mt-1 block text-[0.8125rem] leading-snug sm:pl-[30px]">{s.note}</span>}
        </li>
      ))}
    </ol>
  );
}
