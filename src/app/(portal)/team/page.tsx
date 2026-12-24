import { redirect } from "next/navigation";
import { DrawerButton } from "@/components/drawer";
import { InviteForm } from "@/components/forms";
import { PeopleList } from "@/components/person";
import { Card, Empty, Initials, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { when } from "@/lib/format";
import { requirePrudent } from "@/server/auth";
import { listPeople } from "@/server/people";

export const metadata = { title: "Prudent team" };

export default async function Team() {
  const v = await requirePrudent();
  if (!v.isAdmin) redirect("/");
  const { users, invites, history } = await listPeople(getDb(), v),
    unfinished = users.filter((u) => !u.role);
  return (
    <>
      <PageHead
        title="Prudent team"
        sub="Colleagues who can see and manage every record. Clients are invited from their own business page."
        actions={
          <DrawerButton label="Invite a colleague" icon="plus" intro="They will see every record of every business.">
            <InviteForm orgId="prudent" team />
          </DrawerButton>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-5">
          <Card title="People" flush>
            <PeopleList
              users={users.filter((u) => u.role === "prudent")}
              invites={invites.filter((i) => !i.orgId)}
              me={v.userId}
              empty="Invite your colleagues to share the work."
            />
          </Card>
          {unfinished.length > 0 && (
            <Card title="Still signing up" note="They cannot see any records." flush>
              <ul className="rows border-t border-line">
                {unfinished.map((u) => (
                  <li key={u.id} className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
                    <Initials name={u.name} />
                    <div className="min-w-0">
                      <h3>{u.name}</h3>
                      <p className="meta [overflow-wrap:anywhere]">{u.email}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        {history.length ? (
          <Card title="Recent account changes">
            <ol className="time">
              {history.map((h) => (
                <li key={h.id} className="done">
                  {h.summary}
                  <p className="meta">
                    {h.by ?? "Prudent’s system"}, {when(h.at)}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        ) : (
          <Card title="Recent account changes" flush>
            <Empty icon="history" title="No changes yet">
              Invitations, new passwords and closed accounts are listed here.
            </Empty>
          </Card>
        )}
      </div>
    </>
  );
}
