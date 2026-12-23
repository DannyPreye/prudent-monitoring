import { ActionForm, Field } from "@/components/form";
import { getDb } from "@/db";
import { naira, plural } from "@/lib/format";
import { createOrganisation, updateOrganisation } from "@/server/actions";
import { requirePrudent } from "@/server/auth";
import { listOrganisations, listTransactions } from "@/server/queries";

export const metadata = { title: "Profiles" };
type Org = Awaited<ReturnType<typeof listOrganisations>>[number];
const Details = ({ o }: { o?: Org }) => <><Field label="Name" name="name" defaultValue={o?.name} /><Field label="Sector" name="sector" defaultValue={o?.sector ?? ""} hint="Optional" /><Field label="Location" name="location" defaultValue={o?.location ?? ""} hint="Optional" /><Field label="Contact person" name="contactName" defaultValue={o?.contactName ?? ""} hint="Optional" /><Field label="Contact email" name="contactEmail" type="email" defaultValue={o?.contactEmail ?? ""} hint="Optional" /></>;
export default async function Profiles() {
  const v = await requirePrudent(), db = getDb();
  const [orgs, list] = await Promise.all([listOrganisations(db), listTransactions(db, v)]);
  const group = (kind: Org["kind"], title: string) => <section className="sheet"><h2>{title}</h2><div className="rows">{orgs.filter((o) => o.kind === kind).map((o) => {
    const mine = kind === "investee" ? list.filter((t) => t.ownerId === o.id) : list.filter((t) => t.investors.some((i) => i.investorId === o.id));
    const out = kind === "investee" ? mine.reduce((n, t) => n + t.outstanding, 0) : mine.flatMap((t) => t.investors).filter((i) => i.investorId === o.id).reduce((n, i) => n + i.outstanding, 0);
    return <div key={o.id}><div className="between"><h3>{o.name}</h3><b>{naira(out)} outstanding</b></div><p className="small soft">{[o.sector, o.location, o.contactName, o.contactEmail].filter(Boolean).join(", ") || "No details yet"}. {plural(mine.length, "transaction")}.</p><details className="more" style={{ marginTop: ".7rem" }}><summary className="btn quiet slim">Edit profile</summary><ActionForm action={updateOrganisation} submit="Save changes"><input type="hidden" name="id" value={o.id} /><Details o={o} /></ActionForm></details></div>; })}</div></section>;
  return <><div className="head"><div><h1>Profiles</h1><p>The businesses you monitor and the investors who finance them.</p></div></div><div className="split"><div>{group("investee", "Investees")}{group("investor", "Investors")}</div><aside className="sheet"><h2>Add a profile</h2><ActionForm action={createOrganisation} submit="Add profile" reset><Field as="select" label="Type" name="kind"><option value="investee">Investee</option><option value="investor">Investor</option></Field><Details /></ActionForm></aside></div></>;
}
