import { redirect } from "next/navigation";
import { ActionForm, Field } from "@/components/form";
import { getDb } from "@/db";
import { when } from "@/lib/format";
import { cancelInvite, invitePerson, resetAccess, switchAccount } from "@/server/actions";
import { requirePrudent } from "@/server/auth";
import { listPeople } from "@/server/people";
import { listOrganisations } from "@/server/queries";

export const metadata = { title: "People" };
export default async function People() {
  const v = await requirePrudent();
  if (!v.isAdmin) redirect("/");
  const db = getDb(), [{ users, invites, history }, orgs] = await Promise.all([listPeople(db, v), listOrganisations(db)]);
  const unfinished = users.filter((u) => !u.role);
  const groups = [{ id: null as string | null, name: "Prudent", note: "Sees and manages every record" }, ...orgs.map((o) => ({ id: o.id, name: o.name, note: o.kind === "investor" ? "Investor" : "Investee" }))];
  return (
    <>
      <div className="head"><div><h1>People</h1><p>Who can sign in, and what they can see.</p></div></div>
      <div className="split">
        <div>{groups.map((g) => { const mine = users.filter((u) => (g.id ? u.orgId === g.id : u.role === "prudent")), waiting = invites.filter((i) => i.orgId === g.id); return (
          <section className="sheet" key={g.id ?? "prudent"}><div className="between" style={{ marginBottom: "1rem" }}><h2>{g.name}</h2><span className="small soft">{g.note}</span></div>
            {mine.length + waiting.length ? <div className="rows">
              {mine.map((u) => <div key={u.id}><div className="between"><h3>{u.name}</h3><span className="flex gap-2">{u.isAdmin && <span className="tag old">Admin</span>}{u.disabledAt && <span className="tag watch">Switched off</span>}</span></div><p className="small soft" style={{ overflowWrap: "anywhere" }}>{u.email}{u.demo ? ". Shared demo account" : ""}</p>
                {!u.demo && u.id !== v.userId && <div className="flex flex-wrap items-start gap-3" style={{ marginTop: ".7rem" }}>{!u.disabledAt && <ActionForm action={resetAccess} submit="New password link" quiet slim><input type="hidden" name="id" value={u.id} /></ActionForm>}<ActionForm action={switchAccount} submit={u.disabledAt ? "Switch on" : "Switch off"} quiet slim><input type="hidden" name="id" value={u.id} /><input type="hidden" name="on" value={u.disabledAt ? "1" : "0"} /></ActionForm></div>}</div>)}
              {waiting.map((i) => <div key={i.id}><div className="between"><h3>{i.name}</h3><span className="tag draft">Invited</span></div><p className="small soft" style={{ overflowWrap: "anywhere" }}>{i.email}. Link works until {when(i.expiresAt)}</p><div style={{ marginTop: ".7rem" }}><ActionForm action={cancelInvite} submit="Cancel invitation" quiet slim><input type="hidden" name="id" value={i.id} /></ActionForm></div></div>)}
            </div> : <p className="empty">Nobody here can sign in yet.</p>}
          </section>); })}
          {unfinished.length > 0 && <section className="sheet"><h2>Still signing up</h2><div className="rows">{unfinished.map((u) => <div key={u.id}><h3>{u.name}</h3><p className="small soft" style={{ overflowWrap: "anywhere" }}>{u.email}. They cannot see any records.</p></div>)}</div></section>}</div>
        <aside>
          <section className="sheet"><h2>Invite someone</h2><ActionForm action={invitePerson} submit="Make the invitation" reset><Field label="Name" name="name" /><Field label="Email" name="email" type="email" /><Field as="select" label="Joins" name="orgId" hint="A business sees only its own records. Prudent sees every record." defaultValue=""><option value="">Choose one</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}<option value="prudent">Prudent team</option></Field><label className="check"><input type="checkbox" name="isAdmin" value="1" /><span>Can manage people<span className="small soft"> (Prudent only)</span></span></label></ActionForm></section>
          <section className="sheet"><h2>Recent changes</h2>{history.length ? <ol className="time">{history.map((h) => <li key={h.id} className="solid"><div>{h.summary}<p className="small soft">{h.by ?? "System"}, {when(h.at)}</p></div></li>)}</ol> : <p className="empty">Account changes will be listed here.</p>}</section>
        </aside>
      </div>
    </>
  );
}
