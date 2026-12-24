import { TransactionWizard } from "@/components/transaction-wizard";
import { PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { requirePrudent } from "@/server/auth";
import { listCommodities, listOrganisations } from "@/server/queries";

export const metadata = { title: "Open a transaction" };

export default async function NewTransaction({
  searchParams,
}: {
  searchParams: Promise<{ /** A business to start with. */ for?: string }>;
}) {
  await requirePrudent();
  const [asked, orgs, commodities] = await Promise.all([
    searchParams,
    listOrganisations(getDb()),
    listCommodities(getDb()),
  ]);
  const pick = (kind: string) =>
    orgs.filter((o) => o.kind === kind && o.checkedAt).map(({ id, name }) => ({ id, name }));
  const chosen = orgs.find((o) => o.id === asked.for && o.checkedAt);
  return (
    <>
      <PageHead back={{ href: "/transactions", label: "All transactions" }} title="Open a transaction" />
      <TransactionWizard
        start={chosen && { [chosen.kind === "investor" ? "investorId" : "ownerId"]: chosen.id }}
        investees={pick("investee")}
        investors={pick("investor")}
        commodities={commodities.map(({ id, name, slug }) => ({ id, name, slug }))}
      />
    </>
  );
}
