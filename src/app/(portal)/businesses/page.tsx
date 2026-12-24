import Link from "next/link";
import { DrawerButton } from "@/components/drawer";
import { FilterList } from "@/components/filter-list";
import { AddBusinessForm } from "@/components/forms";
import { Card, Chip, Empty, Initials, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { day, naira, plural } from "@/lib/format";
import { requirePrudent } from "@/server/auth";
import { listOrganisations, myTransactions } from "@/server/queries";
import { standing } from "./standing";

export const metadata = { title: "Businesses" };
type Org = Awaited<ReturnType<typeof listOrganisations>>[number];

function BusinessRow({ o, deals, outstanding }: { o: Org; deals: number; outstanding: number }) {
  return (
    <article className="opens flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 sm:px-6">
      <Initials name={o.name} size={44} />
      <div className="min-w-0 flex-1 basis-52">
        <h3>
          <Link className="cover" href={`/businesses/${o.id}`}>
            {o.name}
          </Link>
        </h3>
        <p className="meta">
          {[o.kind === "investor" ? "Investor" : "Investee", o.sector, o.location].filter(Boolean).join(", ")}
        </p>
      </div>
      {o.checkedAt ? (
        <div className="max-sm:basis-full max-sm:pl-[60px] sm:text-right">
          <b className="tabular-nums">{naira(outstanding)}</b>{" "}
          <p className="meta max-sm:inline">outstanding, {plural(deals, "transaction")}</p>
        </div>
      ) : (
        <Chip tone="wait" icon="clock">
          Signed up {day(o.createdAt)}, to check
        </Chip>
      )}
    </article>
  );
}

export default async function Businesses() {
  await requirePrudent();
  const [orgs, list] = await Promise.all([listOrganisations(getDb()), myTransactions()]);
  const sorted = [...orgs].sort((a, b) => Number(!!a.checkedAt) - Number(!!b.checkedAt)),
    waiting = orgs.filter((o) => !o.checkedAt).length;
  const add = (
    <DrawerButton
      label="Add a business"
      icon="plus"
      intro="Add the businesses you monitor and the investors who finance them. You can invite their people afterwards."
    >
      <AddBusinessForm />
    </DrawerButton>
  );
  return (
    <>
      <PageHead
        title="Businesses"
        sub={
          waiting
            ? `${plural(waiting, "new business", "new businesses")} to check.`
            : "The businesses you monitor and the investors who finance them."
        }
        actions={add}
      />
      <Card flush>
        {orgs.length ? (
          <FilterList
            search="Search businesses"
            groups={[
              { id: "new", label: "To check" },
              { id: "investee", label: "Investees" },
              { id: "investor", label: "Investors" },
            ]}
            items={sorted.map((o) => ({
              key: o.id,
              text: [o.name, o.kind, o.sector, o.location, o.contactName].join(" "),
              groups: [o.checkedAt ? o.kind : "new"],
              node: <BusinessRow o={o} {...standing(o, list)} />,
            }))}
          />
        ) : (
          <Empty icon="building" title="No businesses yet" action={add}>
            Add an investee and an investor before you open a transaction.
          </Empty>
        )}
      </Card>
    </>
  );
}
