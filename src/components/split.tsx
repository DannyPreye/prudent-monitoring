import Link from "next/link";
import { naira } from "@/lib/format";
import { Icon } from "./icons";

export type Part = { key: string; label: string; sub?: string; amount: number; hue: string; href?: string };

/** One sum of money split into where it is now. The list under the bar carries every figure. */
export function MoneySplit({ parts, title }: { parts: Part[]; title: string }) {
  const shown = parts.filter((p) => p.amount > 0);
  return (
    <div>
      <h2 className="text-[0.9375rem]">{title}</h2>
      <div className="mt-3 flex h-3 gap-[3px]" aria-hidden>
        {shown.map((p) => (
          <i key={p.key} className="rounded-full" style={{ flex: `${p.amount} 1 0`, minWidth: 8, background: p.hue }} />
        ))}
      </div>
      <ul className="mt-2.5 -mb-2">
        {shown.map((p) => (
          <li
            key={p.key}
            className={`relative -mx-2.5 flex items-center gap-3 rounded-lg px-2.5 py-2 ${p.href ? "hover:bg-white/60" : ""}`}
          >
            <i className="size-2.5 shrink-0 rounded-full" style={{ background: p.hue }} aria-hidden />
            <span className="min-w-0 flex-1 leading-snug">
              {p.href ? (
                <Link href={p.href} className="font-[590] after:absolute after:inset-0 after:rounded-lg">
                  {p.label}
                </Link>
              ) : (
                <span className="font-[590]">{p.label}</span>
              )}
              {p.sub && <span className="text-soft"> · {p.sub}</span>}
            </span>
            <span className="font-[620] tabular-nums">{naira(p.amount)}</span>
            {p.href ? <Icon name="right" size={16} className="text-faint" /> : <span className="w-4" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
