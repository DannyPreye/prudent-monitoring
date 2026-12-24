import { notFound } from "next/navigation";
import { DrawerButton } from "@/components/drawer";
import { ActionForm } from "@/components/form";
import { EditBusinessForm, InviteForm } from "@/components/forms";
import { PeopleList } from "@/components/person";
import { TransactionRow } from "@/components/transaction";
import { Card, Empty, Facts, Initials, LinkButton, Notice, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { day, naira, plural } from "@/lib/format";
import { confirmBusiness, connectBusiness, declineBusiness } from "@/server/actions";
import type { Viewer } from "@/server/access";
import { requirePrudent } from "@/server/auth";
import { listPeople } from "@/server/people";
import { listOrganisations, myTransactions, orgsWithConfirmedEmail } from "@/server/queries";
import { standing } from "../standing";

export const metadata = { title: "Business" };
type Org = Awaited<ReturnType<typeof listOrganisations>>[number];

/** Someone signed up on their own. Prudent decides whether they are who they say they are. */
function CheckPanel({ o, twin, confirmed, viewer }: { o: Org; /** A confirmed business with the same name. */ twin?: Org; confirmed: boolean; viewer: Viewer }) {
  const id = <input type="hidden" name="id" value={o.id} />;
  const decline = viewer.isAdmin && <DrawerButton label="Decline" look="risky" title={`Decline ${o.name}?`} intro="This switches off their account and cannot be undone."><ActionForm action={declineBusiness} submit={`Yes, decline ${o.name}`} look="risky">{id}</ActionForm></DrawerButton>;
  if (twin) return (
    <Notice tone="risk" icon="alert" title={`${twin.name} already has a confirmed profile`} action={viewer.isAdmin && <>{<DrawerButton label="Connect them" look="second" title={`Connect them to ${twin.name}?`} intro={`${o.contactName} will see every record of ${twin.name}.`}><ActionForm action={connectBusiness} submit={`Yes, connect to ${twin.name}`}>{id}</ActionForm></DrawerButton>}{decline}</>}>
      {o.contactName} ({o.contactEmail}) may be a colleague or an impostor. Contact {twin.name} directly before you decide.{!viewer.isAdmin && " An admin has to deal with this."}
    </Notice>
  );
  return (
    <Notice tone="wait" icon="shield" title="Check this business before you use it" action={<><ActionForm action={confirmBusiness} submit="Confirm this business" className="">{id}</ActionForm>{decline}</>}>
      {o.contactName} signed up on {day(o.createdAt)} with {o.contactEmail}. {confirmed ? "That email address is confirmed. Check that they really act for this business." : "That email address is not confirmed, so contact the business another way first."}
    </Notice>
  );
}

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const v = await requirePrudent(), db = getDb(), { id } = await params;
  const [orgs, list, confirmed, people] = await Promise.all([listOrganisations(db), myTransactions(), orgsWithConfirmedEmail(db), v.isAdmin ? listPeople(db, v) : null]);
  const o = orgs.find((x) => x.id === id);
  if (!o) notFound();
  const { mine, outstanding } = standing(o, list), twin = o.checkedAt ? undefined : orgs.find((x) => x.checkedAt && x.name.toLowerCase() === o.name.toLowerCase());
  const invite = <DrawerButton label="Invite someone" icon="mail" look="second small" title={`Invite someone to ${o.name}`} intro={`They will only see the records of ${o.name}.`}><InviteForm orgId={o.id} /></DrawerButton>;
  return (
    <>
      <PageHead
        back={{ href: "/businesses", label: "All businesses" }}
        lead={<Initials name={o.name} size={56} />}
        title={o.name}
        sub={[o.kind === "investor" ? "Investor" : "Investee", o.sector, o.location].filter(Boolean).join(", ")}
        actions={<DrawerButton label="Edit details" icon="edit" look="second"><EditBusinessForm b={{ id: o.id, name: o.name, sector: o.sector, location: o.location, contactName: o.contactName, contactEmail: o.contactEmail }} /></DrawerButton>}
      />
      {!o.checkedAt && <CheckPanel o={o} twin={twin} confirmed={confirmed.has(o.id)} viewer={v} />}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card title="Transactions" note={mine.length ? `${plural(mine.length, "transaction")}, with ${naira(outstanding)} outstanding` : undefined} flush>
          {mine.length ? <div className="rows border-t border-line">{mine.map((t) => <TransactionRow key={t.id} t={t} staff />)}</div>
            : <Empty icon="box" title="No transactions yet" action={o.checkedAt && <LinkButton href="/transactions/new" icon="plus" second>Open a transaction</LinkButton>}>{o.checkedAt ? undefined : "Confirm the business first."}</Empty>}
        </Card>
        <div className="grid gap-5">
          <Card title="Details"><Facts items={[["Trades or finances", o.sector ?? "Not given"], ["Based in", o.location ?? "Not given"], ["Contact", o.contactName ?? "Not given"], ["Email", o.contactEmail ?? "Not given"], ["Added", day(o.createdAt)]]} /></Card>
          {people && <Card title="Who can sign in" flush action={invite}><PeopleList users={people.users.filter((u) => u.orgId === o.id)} invites={people.invites.filter((i) => i.orgId === o.id)} me={v.userId} empty={`Invite someone from ${o.name} so they can see their records.`} /></Card>}
        </div>
      </div>
    </>
  );
}
