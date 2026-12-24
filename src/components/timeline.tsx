import { day, dayShort, daysTo, inDays, plural, today } from "@/lib/format";
import type { TransactionSummary } from "@/server/read";
import { Icon } from "./icons";

type Step = { id: string; title: string; on: string; state: "done" | "late" | "next" | "later" | "skipped" | "edge" };
const standing = (s: Step) =>
  s.state === "done"
    ? "Confirmed"
    : s.state === "skipped"
      ? "Not in any report"
      : s.state === "late"
        ? `Overdue by ${plural(-daysTo(s.on), "day")}`
        : `Due ${inDays(s.on)}`;

function Marker({ state }: { state: Step["state"] }) {
  const look = {
    done: "bg-green text-white",
    late: "bg-risk-wash text-risk ring-2 ring-risk ring-inset",
    next: "bg-white ring-[2.5px] ring-green ring-inset",
    later: "bg-white ring-2 ring-line-strong ring-inset",
    skipped: "bg-white ring-2 ring-line-strong ring-inset",
    edge: "bg-line-strong",
  }[state];
  return (
    <span
      className={`relative z-[1] grid shrink-0 place-items-center rounded-full ${state === "edge" ? "mx-[5px] size-3" : "size-[22px]"} ${look}`}
      aria-hidden
    >
      {state === "done" && <Icon name="check" size={13} />}
      {state === "late" && <span className="text-xs leading-none font-[680]">!</span>}
    </span>
  );
}

/** From the first day to the last, with today marked, so it is clear whether goods and money are keeping up with time. */
export function Timeline({
  t: { startsOn, endsOn, milestones, outstanding },
}: {
  t: Pick<TransactionSummary, "startsOn" | "endsOn" | "milestones" | "outstanding">;
}) {
  const now = today(),
    next = milestones.find((m) => !m.done)?.id;
  const steps: Step[] = [
    { id: "start", title: "Started", on: startsOn, state: "edge" },
    ...milestones.map((m) => ({
      id: m.id,
      title: m.title,
      on: m.dueOn,
      state: m.done
        ? ("done" as const)
        : !outstanding
          ? ("skipped" as const)
          : m.dueOn < now
            ? ("late" as const)
            : m.id === next
              ? ("next" as const)
              : ("later" as const),
    })),
  ];
  if (steps.at(-1)!.on < endsOn)
    steps.push({ id: "end", title: endsOn < now ? "Ended" : "Ends", on: endsOn, state: "edge" });
  if (startsOn > now) steps[0].title = "Starts";
  const at = steps.findLastIndex((s) => s.on <= now),
    span = at >= 0 && at < steps.length - 1 ? daysTo(steps[at + 1].on, steps[at].on) : 0;
  const part = span ? daysTo(now, steps[at].on) / span : 0;
  const words = (s: Step) => (
    <>
      <span className={`block leading-snug font-[590] ${s.state === "edge" ? "text-soft" : ""}`}>{s.title}</span>
      <span className={`mt-0.5 block text-sm ${s.state === "late" ? "font-[570] text-risk" : "text-soft"}`}>
        {day(s.on)}
        {s.state !== "edge" && <span className="block">{standing(s)}</span>}
      </span>
    </>
  );
  const wide = steps.length <= 7;
  return (
    <>
      {wide && (
        <ol className="hidden pt-7 md:grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((s, i) => (
            <li key={s.id} className="relative">
              {i < steps.length - 1 && (
                <span
                  className={`absolute right-0 top-[10px] h-[3px] bg-line ${i ? "left-0" : "left-[11px]"}`}
                  aria-hidden
                >
                  <span
                    className="block h-full bg-edge"
                    style={{ width: `${i < at ? 100 : i === at ? part * 100 : 0}%` }}
                  />
                </span>
              )}
              {i === at && span > 0 && (
                <span
                  className="absolute -top-6 z-[2] grid -translate-x-1/2 justify-items-center text-xs font-[640]"
                  style={{ left: `${Math.max(6, part * 100)}%` }}
                >
                  Today
                  <span className="mt-0.5 h-[21px] w-[2px] rounded-full bg-ink" />
                </span>
              )}
              <span className="flex h-[23px] items-center">
                <Marker state={s.state} />
              </span>
              <div className="mt-2.5 pr-4">{words(s)}</div>
            </li>
          ))}
        </ol>
      )}
      <ol className={wide ? "md:hidden" : ""}>
        {steps.map((s, i) => (
          <li key={s.id} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < steps.length - 1 && (
              <span
                className={`absolute top-2 -bottom-2 left-[10px] w-[2px] ${i < at ? "bg-edge" : "bg-line"}`}
                aria-hidden
              />
            )}
            <span className="mt-px flex h-[23px] w-[22px] items-center justify-center">
              <Marker state={s.state} />
            </span>
            <div className="min-w-0 flex-1">
              {words(s)}
              {i === at && span > 0 && (
                <span className="mt-3 -ml-9 flex items-center gap-2 text-xs font-[640]">
                  <i className="relative z-[1] ml-[3px] h-[2px] w-4 bg-ink" aria-hidden />
                  Today, {dayShort(now)}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
