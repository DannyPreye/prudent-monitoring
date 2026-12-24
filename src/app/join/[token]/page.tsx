import { Alone } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { acceptLink, signOutHere } from "@/server/actions";
import { currentPerson, onlySignedOut } from "@/server/auth";
import { readLink } from "@/server/people";

export const metadata = { title: "Choose your password" };

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params,
    link = await readLink(getDb(), token);
  if (!link) {
    await onlySignedOut();
    return (
      <Alone
        title="This link no longer works"
        intro="It has expired or was already used. Ask your Prudent contact for a new one."
      >
        <LinkButton href="/login">Go to sign in</LinkButton>
      </Alone>
    );
  }
  const joining = link.purpose === "join",
    me = await currentPerson();
  if (me)
    return (
      <Alone
        title={`You are signed in as ${me.name}`}
        intro={
          joining
            ? `This invitation is for ${link.email}. Sign out here before you open it.`
            : `This link sets a new password for ${link.email}. Sign out here before you use it.`
        }
      >
        <div className="grid gap-3">
          <LinkButton href="/">Go to my dashboard</LinkButton>
          <ActionForm action={signOutHere} submit="Sign out and continue" look="second" inline wide />
        </div>
      </Alone>
    );
  return (
    <Alone
      title={joining ? `Welcome, ${link.name}` : "Choose a new password"}
      intro={
        joining
          ? `You are joining ${link.org ?? "the Prudent team"} as ${link.email}.`
          : `For ${link.email}. You will be signed out on every other device.`
      }
    >
      <ActionForm action={acceptLink} submit={joining ? "Create my account" : "Save new password"} inline wide>
        <input type="hidden" name="token" value={token} />
        {/* Lets a password manager save the password under the right name. */}
        <input type="hidden" name="username" autoComplete="username" value={link.email} readOnly />
        <Field label="Password" name="password" type="password" autoComplete="new-password" meter />
        <Field label="Confirm password" name="again" type="password" autoComplete="new-password" />
      </ActionForm>
    </Alone>
  );
}
