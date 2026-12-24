"use client";
import { useState } from "react";
import { Icon } from "./icons";

export type FilterItem = {
  key: string;
  /** Everything a search should match. */ text: string;
  groups?: string[];
  node: React.ReactNode;
};

/** Finds things in a list as people type. The rows arrive ready made, so nothing has to load again. */
export function FilterList({
  items,
  groups = [],
  search,
  empty = "Nothing matches that.",
  className = "rows",
}: {
  items: FilterItem[];
  groups?: { id: string; label: string }[];
  search?: string;
  empty?: string;
  className?: string;
}) {
  const [q, setQ] = useState(""),
    [asked, setGroup] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const inGroup = (i: FilterItem, g: string) => !g || i.groups?.includes(g);
  const choices = groups.filter((g) => items.some((i) => inGroup(i, g.id)));
  // A group that has emptied loses its button, so the list goes back to showing everything.
  const group = choices.some((g) => g.id === asked) ? asked : "";
  const shown = items.filter((i) => inGroup(i, group) && words.every((w) => i.text.toLowerCase().includes(w)));
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
        {search && (
          <label className="relative min-w-0 flex-1 basis-60">
            <span className="sr-only">{search}</span>
            <Icon
              name="search"
              size={18}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-soft"
            />
            <input
              type="search"
              className="box !pl-10"
              placeholder={search}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        )}
        {choices.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
            {[{ id: "", label: "All" }, ...choices].map((g) => (
              <button
                key={g.id}
                type="button"
                aria-pressed={group === g.id}
                onClick={() => setGroup(g.id)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-[590] ${group === g.id ? "border-ink bg-ink text-white" : "border-line-strong bg-white hover:border-edge"}`}
              >
                {g.label}
                <span className={`tabular-nums ${group === g.id ? "text-white/75" : "text-soft"}`}>
                  {items.filter((i) => inGroup(i, g.id)).length}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {q || group ? `${shown.length} shown` : ""}
      </p>
      {shown.length ? (
        <ul className={className}>
          {shown.map((i) => (
            <li key={i.key}>{i.node}</li>
          ))}
        </ul>
      ) : (
        <p className="px-6 py-10 text-center text-soft">{empty}</p>
      )}
    </>
  );
}
