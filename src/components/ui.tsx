import Link from "next/link";
import { Icon, type IconName } from "./icons";

export type Tone = "plain" | "good" | "wait" | "risk" | "hot";

export function Chip({ tone = "plain", icon, children }: { tone?: Tone; icon?: IconName; children: React.ReactNode }) {
  return (
    <span className={`chip ${tone}`}>
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}

export function Tile({ icon, tone = "plain" }: { icon: IconName; tone?: Tone }) {
  return (
    <span className={`tile ${tone}`} aria-hidden>
      <Icon name={icon} />
    </span>
  );
}

export function LinkButton({
  href,
  icon,
  second,
  small,
  className = "",
  children,
}: {
  href: string;
  icon?: IconName;
  second?: boolean;
  small?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={`btn ${second ? "second" : ""} ${small ? "small" : ""} ${className}`}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </Link>
  );
}

/** The top of every page: where you are, what it is, and what you can do here. */
export function PageHead({
  title,
  sub,
  back,
  lead,
  actions,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  back?: { href: string; label: string };
  lead?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 lg:mb-7">
      {back && (
        <Link
          href={back.href}
          className="mb-3 -ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-sm font-[570] text-soft hover:text-ink"
        >
          <Icon name="back" size={16} />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 items-start gap-4 sm:items-center">
          {lead}
          <div className="min-w-0">
            <h1>{title}</h1>
            {sub && <div className="mt-1.5 text-soft">{sub}</div>}
          </div>
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
    </header>
  );
}

export function Card({
  title,
  note,
  action,
  className = "",
  id,
  flush,
  children,
}: {
  title?: React.ReactNode;
  note?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  id?: string;
  /** Lets rows run to the edge. */ flush?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className={`card ${className}`} id={id}>
      {title && (
        <div
          className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-5 sm:px-6 ${flush ? "pb-3" : "pb-4"}`}
        >
          <div>
            <h2>{title}</h2>
            {note && <p className="meta mt-0.5">{note}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : `px-5 pb-5 sm:px-6 sm:pb-6 ${title ? "" : "pt-5 sm:pt-6"}`}>{children}</div>
    </section>
  );
}

/** Says plainly that there is nothing here, and what will change that. */
export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: IconName;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-1.5 px-6 py-9 text-center">
      <Tile icon={icon} />
      <h3 className="mt-2">{title}</h3>
      {children && <p className="max-w-[46ch] text-soft">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export type Fact = [label: React.ReactNode, value: React.ReactNode] | false | null | undefined;
export function Facts({ items, className = "" }: { items: Fact[]; className?: string }) {
  return (
    <dl className={`rows ${className}`}>
      {items.map(
        (f, i) =>
          f && (
            <div key={i} className="flex items-baseline justify-between gap-5 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-soft">{f[0]}</dt>
              <dd className="min-w-0 text-right font-[590] tabular-nums [overflow-wrap:anywhere]">{f[1]}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** Tells people what just happened, or what to do next. */
export function Notice({
  tone = "good",
  icon,
  title,
  children,
  action,
}: {
  tone?: Tone;
  icon: IconName;
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const look = {
    good: "border-[#bfdcca] bg-wash",
    risk: "border-risk-line bg-risk-wash",
    hot: "border-risk-line bg-risk-wash",
    wait: "border-[#efdca6] bg-amber-wash",
    plain: "border-line bg-card",
  }[tone];
  return (
    <section
      className={`mb-5 flex flex-wrap items-start gap-x-4 gap-y-3 rounded-2xl border p-4 sm:items-center sm:p-5 ${look}`}
    >
      <span
        className={`grid size-[42px] shrink-0 place-items-center rounded-xl bg-white ${{ good: "text-green", risk: "text-risk", hot: "text-risk", wait: "text-amber", plain: "text-soft" }[tone]}`}
        aria-hidden
      >
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <h2>{title}</h2>
        {children && <div className="prose-width mt-0.5">{children}</div>}
      </div>
      {action && <div className="flex flex-wrap gap-2.5">{action}</div>}
    </section>
  );
}

export function Initials({ name, size = 40 }: { name: string; size?: number }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span
      className="grid shrink-0 place-items-center bg-wash font-[640] text-green-dark"
      style={{ width: size, height: size, borderRadius: size * 0.27, fontSize: size * 0.36 }}
      aria-hidden
    >
      {letters}
    </span>
  );
}

/** A day as a small calendar leaf. */
export function DateLeaf({ on, tone = "plain" }: { on: string; tone?: "plain" | "risk" }) {
  const d = new Date(`${on}T12:00:00Z`);
  return (
    <time
      dateTime={on}
      className={`grid w-11 shrink-0 justify-items-center rounded-xl py-1.5 leading-none ${tone === "risk" ? "bg-risk-wash text-risk" : "bg-canvas"}`}
    >
      <span className="text-[1.0625rem] font-[640]">{d.getUTCDate()}</span>
      <span className={`mt-1 text-[0.6875rem] font-[570] ${tone === "risk" ? "" : "text-soft"}`}>
        {d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}
      </span>
    </time>
  );
}
