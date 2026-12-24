import { requireViewer } from "@/server/auth";
import { myTransactions } from "@/server/queries";
import { Business } from "./_home/business";
import { Capital } from "./_home/capital";
import { Desk } from "./_home/desk";
import { Waiting } from "./_home/waiting";

/** Each side opens on the question it comes here to answer. */
export default async function Home() {
  const v = await requireViewer(),
    list = await myTransactions();
  if (v.role === "prudent") return <Desk viewer={v} list={list} />;
  if (!list.length) return <Waiting viewer={v} />;
  return v.role === "investor" ? <Capital viewer={v} list={list} /> : <Business viewer={v} list={list} />;
}
