import { when } from "@/lib/format";
import { cancelInvite, resetAccess, switchAccount } from "@/server/actions";
import type { listPeople } from "@/server/people";
import { DrawerButton } from "./drawer";
import { ActionForm } from "./form";
import { Chip, Empty, Initials } from "./ui";

type People = Awaited<ReturnType<typeof listPeople>>;
type Props = {
  users: People["users"];
  invites: People["invites"];
  /** The signed-in admin, who cannot lock themselves out. */ me: string;
  empty: string;
  action?: React.ReactNode;
};

/** Everyone who can sign in for one business, or for Prudent, and the invitations still open. */
export function PeopleList({ users, invites, me, empty, action }: Props) {
  if (!users.length && !invites.length)
    return (
      <Empty icon="users" title="Nobody can sign in yet" action={action}>
        {empty}
      </Empty>
    );
  return (
    <ul className="rows border-t border-line">
      {users.map((u) => (
        <li key={u.id} className="flex flex-wrap items-start gap-x-3.5 gap-y-3 px-5 py-4 sm:px-6">
          <Initials name={u.name} />
          <div className="min-w-0 flex-1 basis-44">
            <h3 className="flex flex-wrap items-center gap-2">
              {u.name}
              {u.isAdmin && <Chip>Admin</Chip>}
              {u.disabledAt && <Chip tone="risk">Switched off</Chip>}
            </h3>
            <p className="meta [overflow-wrap:anywhere]">
              {u.email}
              {u.demo && ". Shared demo account, so it stays as it is"}
              {u.id === me && ". This is you"}
            </p>
          </div>
          {!u.demo && u.id !== me && (
            <div className="flex flex-wrap items-start gap-2.5">
              {u.disabledAt ? (
                <ActionForm action={switchAccount} submit="Switch on" look="second small">
                  <input type="hidden" name="id" value={u.id} />
                  <input type="hidden" name="on" value="1" />
                </ActionForm>
              ) : (
                <>
                  <DrawerButton
                    label="New password link"
                    look="second small"
                    title={`New password for ${u.name}`}
                    intro="This makes a one-time link that lets them choose a new password. Send it to them yourself."
                  >
                    <ActionForm action={resetAccess} submit="Make the link">
                      <input type="hidden" name="id" value={u.id} />
                    </ActionForm>
                  </DrawerButton>
                  <DrawerButton
                    label="Switch off"
                    look="risky small"
                    title={`Switch off ${u.name}’s account?`}
                    intro="They are signed out everywhere and cannot sign in until you switch it on again."
                  >
                    <ActionForm action={switchAccount} submit="Yes, switch it off" look="risky">
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="on" value="0" />
                    </ActionForm>
                  </DrawerButton>
                </>
              )}
            </div>
          )}
        </li>
      ))}
      {invites.map((i) => (
        <li key={i.id} className="flex flex-wrap items-start gap-x-3.5 gap-y-3 px-5 py-4 sm:px-6">
          <Initials name={i.name} />
          <div className="min-w-0 flex-1 basis-44">
            <h3 className="flex flex-wrap items-center gap-2">
              {i.name}
              <Chip tone="wait" icon="mail">
                Invited
              </Chip>
            </h3>
            <p className="meta [overflow-wrap:anywhere]">
              {i.email}. The link works until {when(i.expiresAt)}
            </p>
          </div>
          <ActionForm action={cancelInvite} submit="Cancel invitation" look="second small">
            <input type="hidden" name="id" value={i.id} />
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}
