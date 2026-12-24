"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Drawer } from "./drawer";
import { Emblem } from "./emblem";
import { Icon, type IconName } from "./icons";

export type MenuLink = {
  href: string;
  label: string;
  icon: IconName;
  count?: number;
  hot?: boolean;
  /** Left out of the phone bar, which has room for five. */ sideOnly?: boolean;
};
export type MenuRecord = { href: string; label: string; sub: string; slug: string; alert: boolean };
export type MenuGroup = { label?: string; links: MenuLink[] };

/** The most exact match wins, so opening a record marks the record and not the list it came from. */
function useCurrent(hrefs: string[]) {
  const path = usePathname();
  return hrefs
    .filter((h) => (h === "/" ? path === "/" : path === h || path.startsWith(`${h}/`)))
    .sort((a, b) => b.length - a.length)[0];
}
/** Shows straight away that a slow page is on its way. */
function Loading() {
  const { pending } = useLinkStatus();
  return pending ? <span className="size-2 animate-pulse rounded-full bg-mint" aria-hidden /> : null;
}
const Count = ({ l }: { l: MenuLink }) =>
  l.count ? (
    <span className={`count ${l.hot ? "hot" : ""}`}>
      {l.count}
      <span className="sr-only"> waiting</span>
    </span>
  ) : null;

export function Menu({
  groups,
  records,
  recordsLabel,
}: {
  groups: MenuGroup[];
  records: MenuRecord[];
  recordsLabel: string;
}) {
  const current = useCurrent([...groups.flatMap((g) => g.links), ...records].map((l) => l.href));
  return (
    <nav aria-label="Main" className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {groups.map((g) => (
        <div key={g.label ?? "main"} className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {g.label && (
            <h2 className="mb-1 px-3 text-[0.8125rem] font-[570] text-rail-faint [font-stretch:100%]">{g.label}</h2>
          )}
          {g.links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rail-link"
              aria-current={current === l.href ? "page" : undefined}
            >
              <Icon name={l.icon} />
              <span className="flex-1">{l.label}</span>
              <Loading />
              <Count l={l} />
            </Link>
          ))}
        </div>
      ))}
      {records.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          <h2 className="mb-1 px-3 text-[0.8125rem] font-[570] text-rail-faint [font-stretch:100%]">{recordsLabel}</h2>
          {records.map((r) => (
            <Link
              key={r.href}
              href={r.href}
              className="rail-link"
              aria-current={current === r.href ? "page" : undefined}
            >
              <Emblem slug={r.slug} size={30} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="line-clamp-2">{r.label}</span>
                <span className="rail-note truncate">{r.sub}</span>
              </span>
              <Loading />
              {r.alert && (
                <span className="size-2 shrink-0 rounded-full bg-coral">
                  <span className="sr-only">Has an alert</span>
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}

/** The same places at the bottom of a phone, within reach of a thumb. */
export function TabBar({ groups }: { groups: MenuGroup[] }) {
  const all = groups.flatMap((g) => g.links.filter((l) => !l.sideOnly)),
    [open, setOpen] = useState(false),
    current = useCurrent(all.map((l) => l.href));
  const shown = all.length > 5 ? all.slice(0, 4) : all,
    rest = all.slice(shown.length);
  return (
    <>
      <nav className="tabbar lg:hidden" aria-label="Main">
        {shown.map((l) => (
          <Link key={l.href} href={l.href} aria-current={current === l.href ? "page" : undefined}>
            <span className="relative">
              <Icon name={l.icon} size={22} />
              {!!l.count && (
                <span
                  className={`count absolute -top-2 left-3 !h-[17px] !min-w-[17px] !text-[0.6875rem] ${l.hot ? "hot" : ""}`}
                >
                  {l.count}
                </span>
              )}
            </span>
            {l.label}
          </Link>
        ))}
        {rest.length > 0 && (
          <button
            type="button"
            aria-current={rest.some((l) => l.href === current) ? "page" : undefined}
            onClick={() => setOpen(true)}
          >
            <span className="relative">
              <Icon name="menu" size={22} />
              {rest.some((l) => l.count) && (
                <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-sun ring-2 ring-white" />
              )}
            </span>
            More
          </button>
        )}
      </nav>
      <Drawer open={open} onClose={() => setOpen(false)} title="More">
        <ul className="rows -my-2">
          {rest.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="flex min-h-14 items-center gap-3.5 font-[590]"
                onClick={() => setOpen(false)}
              >
                <Icon name={l.icon} className="text-soft" />
                <span className="flex-1">{l.label}</span>
                <Count l={l} />
                <Icon name="right" size={18} className="text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      </Drawer>
    </>
  );
}
