import Link from "next/link";
import { Brand } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Menu, TabBar, type MenuGroup, type MenuRecord } from "@/components/menu";
import { Toaster } from "@/components/toaster";
import { Initials } from "@/components/ui";
import { getDb } from "@/db";
import { signOut } from "@/server/actions";
import type { Viewer } from "@/server/access";
import { requireViewer } from "@/server/auth";
import { countWaiting, myTransactions } from "@/server/queries";

const PORTAL = { prudent: "Management portal", investor: "Investor portal", investee: "Investee portal" };

function placesFor(v: Viewer, waiting: Awaited<ReturnType<typeof countWaiting>>): MenuGroup[] {
  const staff = v.role === "prudent",
    activity = { href: "/activity", label: "Activity", icon: "history" as const, sideOnly: !staff };
  const main: MenuGroup = {
    links: [
      { href: "/", label: "Home", icon: "home" },
      { href: "/transactions", label: "Transactions", icon: "box" },
      { href: "/reports", label: "Reports", icon: "report", count: waiting.reports },
      { href: "/risks", label: "Risks", icon: "alert", count: waiting.risks, hot: true },
      { href: "/market", label: "Prices", icon: "chart" },
      ...(staff ? [] : [activity]),
    ],
  };
  if (!staff) return [main];
  return [
    main,
    {
      label: "Manage",
      links: [
        { href: "/businesses", label: "Businesses", icon: "building", count: waiting.businesses },
        ...(v.isAdmin ? [{ href: "/team", label: "Prudent team", icon: "users" as const }] : []),
        activity,
      ],
    },
  ];
}

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const v = await requireViewer(),
    client = v.role !== "prudent";
  const [waiting, list] = await Promise.all([countWaiting(getDb(), v), client ? myTransactions() : []]);
  const groups = placesFor(v, waiting);
  const records: MenuRecord[] = list.slice(0, 8).map((t) => ({
    href: `/transactions/${t.id}`,
    label: v.role === "investor" ? t.owner.name : t.title,
    sub: v.role === "investor" ? t.commodity.name : t.ref,
    slug: t.commodity.slug,
    alert: t.alerts.length > 0,
  }));
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className="rail on-dark p-3.5">
        <Link href="/" className="mb-7 rounded-xl px-2.5 pt-3 pb-1 text-white">
          <Brand note={PORTAL[v.role]} />
        </Link>
        <Menu
          groups={groups}
          records={records}
          recordsLabel={v.role === "investor" ? "Your investments" : "Your records"}
        />
        <div className="mt-auto flex items-center gap-1 pt-6">
          <Link href="/account" className="rail-link min-w-0 flex-1 !px-2">
            <Initials name={v.name} size={34} />
            <span className="min-w-0 leading-tight">
              <span className="line-clamp-2 text-white">{v.name}</span>
              <span className="rail-note">Your account</span>
            </span>
          </Link>
          <form action={signOut}>
            <button
              className="grid size-11 place-items-center rounded-xl hover:bg-white/10 hover:text-white"
              aria-label="Sign out"
              title="Sign out"
            >
              <Icon name="leave" />
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 pb-[84px] lg:pb-0">
        <header className="on-dark sticky top-0 z-20 flex h-[60px] items-center justify-between bg-rail px-5 text-white lg:hidden">
          <Link href="/">
            <Brand note={PORTAL[v.role]} />
          </Link>
          <Link href="/account" className="-mr-1 grid size-11 place-items-center rounded-xl">
            <Initials name={v.name} size={34} />
            <span className="sr-only">Your account, {v.name}</span>
          </Link>
        </header>
        <main id="main" className="container mx-auto px-5 py-6 lg:px-9 lg:py-9">
          {children}
        </main>
      </div>
      <TabBar groups={groups} />
      <Toaster />
    </div>
  );
}
