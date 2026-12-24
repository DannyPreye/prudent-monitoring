"use client";
import { createContext, useContext, useRef, useState } from "react";

export type Tab = { id: string; label: string; count?: number; hot?: boolean };
const Go = createContext<(id: string) => void>(() => {});

/** Sections of one record. Switching is instant, and the address always leads back to the same section. */
export function Tabs({ tabs, initial, children }: { tabs: Tab[]; initial: string; children: React.ReactNode[] }) {
  const [on, setOn] = useState(initial), [asked, setAsked] = useState(initial), bar = useRef<HTMLDivElement>(null);
  if (asked !== initial) { setAsked(initial); setOn(initial); }
  const go = (id: string) => {
    setOn(id);
    const url = new URL(window.location.href);
    if (id === tabs[0].id) url.searchParams.delete("tab"); else url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
    const top = bar.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) bar.current?.scrollIntoView();
    document.getElementById(`tab-${id}`)?.scrollIntoView({ block: "nearest", inline: "center" });
  };
  const move = (e: React.KeyboardEvent) => {
    const at = tabs.findIndex((t) => t.id === on), to = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (to == null) return;
    e.preventDefault();
    const t = tabs[(to + tabs.length) % tabs.length];
    go(t.id);
    document.getElementById(`tab-${t.id}`)?.focus();
  };
  return (
    <Go value={go}>
      <div ref={bar} role="tablist" aria-label="Sections of this transaction" className="tabs scroll-mt-20 -mx-5 px-5 sm:mx-0 sm:px-0" onKeyDown={move}>
        {tabs.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={on === t.id} aria-controls={`panel-${t.id}`} tabIndex={on === t.id ? 0 : -1} onClick={() => go(t.id)}>
            {t.label}
            {!!t.count && <span className={`count ${t.hot ? "hot" : "!bg-line"}`}>{t.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={on !== t.id} className="pt-6">{children[i]}</div>
      ))}
    </Go>
  );
}

/** Opens another section of the same record. */
export function TabLink({ to, className = "link", children }: { to: string; className?: string; children: React.ReactNode }) {
  const go = useContext(Go);
  return <button type="button" className={className} onClick={() => go(to)}>{children}</button>;
}
