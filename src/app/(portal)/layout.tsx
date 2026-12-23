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
      <header className="top"><div className="top-in">
        <Link href="/" className="brand"><Logo />Prudent</Link>
        <Nav links={LINKS[v.role]} />
        <div className="who"><span>{v.name}</span><form action={signOut}><button>Sign out</button></form></div>
      </div></header>
      <main id="main" className="page">{children}</main>
    </>
  );
}
