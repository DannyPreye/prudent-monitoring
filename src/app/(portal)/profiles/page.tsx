import { ActionForm, Field } from "@/components/form";
import { getDb } from "@/db";
import { day, naira, plural } from "@/lib/format";
import { confirmBusiness, connectBusiness, createOrganisation, declineBusiness, updateOrganisation } from "@/server/actions";
import { requirePrudent } from "@/server/auth";
import { listOrganisations, listTransactions, orgsWithConfirmedEmail } from "@/server/queries";

export const metadata = { title: "Profiles" };
type Org = Awaited<ReturnType<typeof listOrganisations>>[number];
const Details = ({ o }: { o?: Org }) => <><Field label="Name" name="name" defaultValue={o?.name} /><Field label="Sector" name="sector" defaultValue={o?.sector ?? ""} hint="Optional" /><Field label="Location" name="location" defaultValue={o?.location ?? ""} hint="Optional" /><Field label="Contact person" name="contactName" defaultValue={o?.contactName ?? ""} hint="Optional" /><Field label="Contact email" name="contactEmail" type="email" defaultValue={o?.contactEmail ?? ""} hint="Optional" /></>;
export default async function Profiles() {
  const v = await requirePrudent(), db = getDb();
  const [orgs, list, confirmed] = await Promise.all([listOrganisations(db), listTransactions(db, v), orgsWithConfirmedEmail(db)]);
  const group = (kind: Org["kind"], title: string) => <section className="sheet"><h2>{title}</h2><div className="rows">{orgs.filter((o) => o.kind === kind && o.checkedAt).map((o) => {
    const mine = kind === "investee" ? list.filter((t) => t.ownerId === o.id) : list.filter((t) => t.investors.some((i) => i.investorId === o.id));
    const out = kind === "investee" ? mine.reduce((n, t) => n + t.outstanding, 0) : mine.flatMap((t) => t.investors).filter((i) => i.investorId === o.id).reduce((n, i) => n + i.outstanding, 0);
    return <div key={o.id}><div className="between"><h3>{o.name}</h3><b>{naira(out)} outstanding</b></div><p className="small soft">{[o.sector, o.location, o.contactName, o.contactEmail].filter(Boolean).join(", ") || "No details yet"}. {plural(mine.length, "transaction")}.</p><details className="more" style={{ marginTop: ".7rem" }}><summary className="btn quiet slim">Edit profile</summary><ActionForm action={updateOrganisation} submit="Save changes"><input type="hidden" name="id" value={o.id} /><Details o={o} /></ActionForm></details></div>; })}</div></section>;
  const joined = orgs.filter((o) => !o.checkedAt), twin = (o: Org) => orgs.find((x) => x.checkedAt && x.name.toLowerCase() === o.name.toLowerCase());
  const waiting = joined.length > 0 && <section className="sheet" id="new"><h2>New businesses to check</h2><div className="rows">{joined.map((o) => <div key={o.id}>
    <div className="between"><h3>{o.name}</h3><span className="tag draft">New {o.kind}</span></div>
    <p className="small soft" style={{ overflowWrap: "anywhere" }}>{[o.sector, o.location].filter(Boolean).join(", ")}. Signed up by {o.contactName}, {o.contactEmail}, on {day(o.createdAt)}.</p>
    {twin(o) ? <p className="say bad" style={{ marginTop: ".7rem" }}>{o.name} already has a confirmed profile. This may be a colleague or an impostor, so contact {o.name} directly before you decide.{v.isAdmin ? "" : " An admin has to deal with it."}</p> : <p className="small" style={{ marginTop: ".5rem" }}>{confirmed.has(o.id) ? "Their email address is confirmed. Check that they really act for this business before you confirm it." : "Their email address is not confirmed. Contact the business another way before you confirm it."}</p>}
    <div className="flex flex-wrap items-start gap-3" style={{ marginTop: ".8rem" }}>{!twin(o) && <ActionForm action={confirmBusiness} submit="Confirm this business" slim><input type="hidden" name="id" value={o.id} /></ActionForm>}{twin(o) && v.isAdmin && <details className="more"><summary className="btn quiet slim">Connect them</summary><ActionForm action={connectBusiness} submit={`Connect to ${twin(o)!.name}`} slim confirm={`${o.contactName} will see every record of ${twin(o)!.name}.`}><input type="hidden" name="id" value={o.id} /></ActionForm></details>}{v.isAdmin && <details className="more"><summary className="btn quiet slim">Decline</summary><ActionForm action={declineBusiness} submit={`Decline ${o.name}`} slim confirm="This switches off their account and cannot be undone."><input type="hidden" name="id" value={o.id} /></ActionForm></details>}</div>
  </div>)}</div></section>;
  return <><div className="head"><div><h1>Profiles</h1><p>The businesses you monitor and the investors who finance them.</p></div></div><div className="split"><div>{waiting}{group("investee", "Investees")}{group("investor", "Investors")}</div><aside className="sheet"><h2>Add a profile</h2><ActionForm action={createOrganisation} submit="Add profile" reset><Field as="select" label="Type" name="kind"><option value="investee">Investee</option><option value="investor">Investor</option></Field><Details /></ActionForm></aside></div></>;
}
