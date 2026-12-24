import { notFound } from "next/navigation";
import { DrawerButton } from "@/components/drawer";
import { EditBusinessForm, InviteForm } from "@/components/forms";
import { PeopleList } from "@/components/person";
import { TransactionRow } from "@/components/transaction";
import { Card, Empty, Facts, Initials, LinkButton, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { day, naira, plural } from "@/lib/format";
import { requirePrudent } from "@/server/auth";
import { listPeople } from "@/server/people";
import { listOrganisations, myTransactions, orgsWithConfirmedEmail } from "@/server/queries";
import { standing } from "../standing";
import { CheckBusiness } from "./check";

export const metadata = { title: "Business" };
export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const v = await requirePrudent(),
    db = getDb(),
    { id } = await params;
  const [orgs, list, confirmed, people] = await Promise.all([
    listOrganisations(db),
    myTransactions(),
    orgsWithConfirmedEmail(db),
    v.isAdmin ? listPeople(db, v) : null,
  ]);
  const o = orgs.find((x) => x.id === id);
  if (!o) notFound();
  const { mine, outstanding } = standing(o, list),
    twin = o.checkedAt ? undefined : orgs.find((x) => x.checkedAt && x.name.toLowerCase() === o.name.toLowerCase());
  const open = (
    <LinkButton href={`/transactions/new?for=${o.id}`} icon="plus" second small>
      Open a transaction
    </LinkButton>
  );
  const invite = (
    <DrawerButton
      label="Invite someone"
      icon="mail"
      look="second small"
      title={`Invite someone to ${o.name}`}
      intro={`They will only see the records of ${o.name}.`}
    >
      <InviteForm orgId={o.id} />
    </DrawerButton>
  );
  return (
    <>
      <PageHead
        back={{ href: "/businesses", label: "All businesses" }}
        lead={<Initials name={o.name} size={56} />}
        title={o.name}
        sub={[o.kind === "investor" ? "Investor" : "Investee", o.sector, o.location].filter(Boolean).join(", ")}
        actions={
          <DrawerButton label="Edit details" icon="edit" look="second">
            <EditBusinessForm
              b={{
                id: o.id,
                name: o.name,
                sector: o.sector,
                location: o.location,
                contactName: o.contactName,
                contactEmail: o.contactEmail,
              }}
            />
          </DrawerButton>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {!o.checkedAt ? (
          <CheckBusiness o={o} twin={twin} confirmed={confirmed.has(o.id)} viewer={v} />
        ) : (
          <Card
            title="Transactions"
            note={
              mine.length ? `${plural(mine.length, "transaction")}, with ${naira(outstanding)} outstanding` : undefined
            }
            action={mine.length > 0 && open}
            flush
          >
            {mine.length ? (
              <div className="rows border-t border-line">
                {mine.map((t) => (
                  <TransactionRow key={t.id} t={t} staff />
                ))}
              </div>
            ) : (
              <Empty icon="box" title="No transactions yet" action={open} />
            )}
          </Card>
        )}
        <div className="grid gap-5">
          <Card title="Details">
            <Facts
              items={[
                ["Trades or finances", o.sector ?? "Not given"],
                ["Based in", o.location ?? "Not given"],
                ["Contact", o.contactName ?? "Not given"],
                ["Email", o.contactEmail ?? "Not given"],
                [o.checkedAt && !o.checkedByName ? "Added" : "Signed up", day(o.createdAt)],
                !!o.checkedByName && [
                  "Checked",
                  <>
                    {day(o.checkedAt!)} by {o.checkedByName}
                  </>,
                ],
              ]}
            />
            {o.checkNote && <p className="mt-3 border-t border-line pt-3 text-soft">{o.checkNote}</p>}
          </Card>
          {people && (
            <Card title="Who can sign in" flush action={invite}>
              <PeopleList
                users={people.users.filter((u) => u.orgId === o.id)}
                invites={people.invites.filter((i) => i.orgId === o.id)}
                me={v.userId}
                empty={`Invite someone from ${o.name} so they can see their records.`}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
