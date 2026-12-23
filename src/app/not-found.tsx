import Link from "next/link";
export default function NotFound() { return <main className="page container mx-auto px-5"><div className="sheet"><h1>We could not find that</h1><p className="soft" style={{ margin: ".7rem 0 1.3rem" }}>It may not exist, or your account may not have access to it.</p><Link className="btn" href="/">Go to your home page</Link></div></main>; }
