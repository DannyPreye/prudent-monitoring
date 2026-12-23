import { TransactionForm } from "@/components/transaction-form";
import { getDb } from "@/db";
import { requirePrudent } from "@/server/auth";
import { listCommodities, listOrganisations } from "@/server/queries";

export const metadata = { title: "Open a transaction" };
export default async function NewTransaction() {
  await requirePrudent();
  const [orgs, commodities] = await Promise.all([listOrganisations(getDb()).then((l) => l.filter((o) => o.checkedAt)), listCommodities(getDb())]);
  const pick = (kind: string) => orgs.filter((o) => o.kind === kind).map(({ id, name }) => ({ id, name }));
  return <><div className="head"><div><h1>Open a transaction</h1><p>You keep this record for the investee. The investor gets access through the contract.</p></div></div><TransactionForm investees={pick("investee")} investors={pick("investor")} commodities={commodities.map(({ id, name }) => ({ id, name }))} /></>;
}
