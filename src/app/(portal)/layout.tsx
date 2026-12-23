import Link from "next/link";
import { Logo } from "@/components/marks";
import { Nav } from "@/components/nav";
import { signOut } from "@/server/actions";
import { requireViewer } from "@/server/auth";

const LINKS = {
  prudent: [{ href: "/", label: "Today" }, { href: "/transactions", label: "Transactions" }, { href: "/market", label: "Prices" }, { href: "/profiles", label: "Profiles" }],
  investor: [{ href: "/", label: "Your capital" }, { href: "/market", label: "Prices" }],
  investee: [{ href: "/", label: "Your business" }, { href: "/market", label: "Prices" }],
};
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const v = await requireViewer();
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top"><div className="top-in container mx-auto px-5">
        <Link href="/" className="brand"><Logo />Prudent</Link>
        <Nav links={v.isAdmin ? [...LINKS.prudent, { href: "/people", label: "People" }] : LINKS[v.role]} />
        <div className="who"><Link href="/account">{v.name}</Link><form action={signOut}><button>Sign out</button></form></div>
      </div></header>
      <main id="main" className="page container mx-auto px-5">{children}</main>
    </>
  );
}
