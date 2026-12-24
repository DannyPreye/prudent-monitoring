"use client";
import { createContext, useContext, useEffect, useRef } from "react";
import { useAddress } from "./address";

export type Tab = { id: string; label: string; count?: number; hot?: boolean };
const Go = createContext<(id: string) => void>(() => {});

/** Sections of one record. Switching is instant, and the address always leads back to the same section. */
export function Tabs({ tabs, children }: { tabs: Tab[]; children: React.ReactNode[] }) {
  const [address, change] = useAddress(),
    bar = useRef<HTMLDivElement>(null);
  const on = tabs.find((t) => t.id === address.get("tab"))?.id ?? tabs[0].id;
  const go = (id: string) => {
    change((p) => {
      if (id === tabs[0].id) p.delete("tab");
      else p.set("tab", id);
    });
    const top = bar.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) bar.current?.scrollIntoView();
  };
  // On a phone the bar is wider than the screen, so the open section is brought to the middle.
  useEffect(() => {
    const b = bar.current,
      tab = document.getElementById(`tab-${on}`);
    if (b && tab) b.scrollTo({ left: tab.offsetLeft - b.offsetLeft - (b.clientWidth - tab.offsetWidth) / 2 });
  }, [on]);
  const move = (e: React.KeyboardEvent) => {
    const at = tabs.findIndex((t) => t.id === on),
      to =
        e.key === "ArrowRight"
          ? at + 1
          : e.key === "ArrowLeft"
            ? at - 1
            : e.key === "Home"
              ? 0
              : e.key === "End"
                ? tabs.length - 1
                : null;
    if (to == null) return;
    e.preventDefault();
    const t = tabs[(to + tabs.length) % tabs.length];
    go(t.id);
    document.getElementById(`tab-${t.id}`)?.focus();
  };
  return (
    <Go value={go}>
      <div
        ref={bar}
        role="tablist"
        aria-label="Sections of this transaction"
        className="tabs scroll-mt-20 -mx-5 px-5 sm:mx-0 sm:px-0"
        onKeyDown={move}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={on === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={on === t.id ? 0 : -1}
            onClick={() => go(t.id)}
          >
            {t.label}
            {!!t.count && <span className={`count ${t.hot ? "hot" : "!bg-line"}`}>{t.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.id}
          id={`panel-${t.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${t.id}`}
          hidden={on !== t.id}
          className="pt-6"
        >
          {children[i]}
        </div>
      ))}
    </Go>
  );
}

/** Opens another section of the same record. */
export function TabLink({
  to,
  className = "link",
  children,
}: {
  to: string;
  className?: string;
  children: React.ReactNode;
}) {
  const go = useContext(Go);
  return (
    <button type="button" className={className} onClick={() => go(to)}>
      {children}
    </button>
  );
}
