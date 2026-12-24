import { DrawerButton } from "@/components/drawer";
import { ActionForm, Field } from "@/components/form";
import { Icon } from "@/components/icons";
import { Card, Tile, type Tone } from "@/components/ui";
import type { Viewer } from "@/server/access";
import { confirmBusiness, connectBusiness, declineBusiness } from "@/server/actions";
import type { listOrganisations } from "@/server/queries";

type Org = Awaited<ReturnType<typeof listOrganisations>>[number];
/** The company register of Nigeria's Corporate Affairs Commission. Anyone can search it. */
const REGISTER = "https://icrp.cac.gov.ng/public-search";

function Step({
  tone,
  icon,
  title,
  action,
  children,
}: {
  tone: Tone;
  icon: "check" | "alert" | "search" | "users";
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-3 px-5 py-4 sm:flex sm:items-center sm:px-6">
      <Tile icon={icon} tone={tone} />
      <div className="min-w-0 [overflow-wrap:anywhere] sm:flex-1">
        <h3>{title}</h3>
        <p className="meta">{children}</p>
      </div>
      {action && <div className="col-start-2">{action}</div>}
    </li>
  );
}

/** Someone signed up on their own. Prudent decides whether the business is real and whether they act for it. */
export function CheckBusiness({
  o,
  twin,
  confirmed,
  viewer,
}: {
  o: Org;
  /** A confirmed business with the same name. */ twin?: Org;
  confirmed: boolean;
  viewer: Viewer;
}) {
  const id = <input type="hidden" name="id" value={o.id} />,
    person = o.contactName ?? "the person who signed up";
  const how = (
    <Field
      as="textarea"
      rows={3}
      label="How did you check?"
      name="note"
      placeholder="Called the number in the company register and spoke to the manager"
      hint="Kept in the history. Only Prudent sees it."
    />
  );
  const decline = viewer.isAdmin && (
    <DrawerButton
      label="Decline"
      look="risky"
      title={`Decline ${o.name}?`}
      intro="This switches off their account and cannot be undone."
    >
      <ActionForm action={declineBusiness} submit={`Yes, decline ${o.name}`} look="risky">
        {id}
        <Field as="textarea" rows={3} label="Why?" name="note" hint="Kept in the history. Only Prudent sees it." />
      </ActionForm>
    </DrawerButton>
  );
  return (
    <Card
      title="Check this business"
      note={`${person} signed up on their own. They see no records until you decide.`}
      flush
    >
      <ol className="rows border-t border-line">
        {confirmed ? (
          <Step tone="good" icon="check" title="The email address works">
            {o.contactEmail} was confirmed by the person who signed up.
          </Step>
        ) : (
          <Step tone="wait" icon="alert" title="The email address is not confirmed">
            Nobody has shown that {o.contactEmail} is theirs. Reach the business another way.
          </Step>
        )}
        {twin ? (
          <Step tone="risk" icon="alert" title={`${twin.name} already has a confirmed profile`}>
            {person} may be a colleague or an impostor. Ask {twin.name} directly before you decide.
          </Step>
        ) : (
          <Step tone="good" icon="check" title="The name is new here">
            No confirmed business is called {o.name}.
          </Step>
        )}
        <Step
          tone="plain"
          icon="search"
          title="Find it in the company register"
          action={
            <a className="btn second small" href={REGISTER} target="_blank" rel="noreferrer">
              Open the CAC register
              <Icon name="outside" size={16} />
            </a>
          }
        >
          Check that the business exists and is active.
        </Step>
        <Step tone="plain" icon="users" title="Speak to the business">
          Use a number you found yourself, and ask if {person} works there.
        </Step>
      </ol>
      <div className="border-t border-line p-5 sm:p-6">
        {!twin ? (
          <ActionForm action={confirmBusiness} submit="Confirm this business">
            {id}
            {how}
          </ActionForm>
        ) : viewer.isAdmin ? (
          <ActionForm action={connectBusiness} submit={`Connect them to ${twin.name}`}>
            <p>
              {person} will see every record of {twin.name}.
            </p>
            {id}
            {how}
          </ActionForm>
        ) : (
          <p>Only an admin can connect someone to a business that is already here.</p>
        )}
        {decline && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-5">
            <p className="text-soft">Not who they say they are?</p>
            {decline}
          </div>
        )}
      </div>
    </Card>
  );
}
