import { Alone } from "@/components/door";
import { ActionForm } from "@/components/form";
import { LinkButton } from "@/components/ui";
import { getDb } from "@/db";
import { confirmEmail } from "@/server/actions";
import { onlySignedOut } from "@/server/auth";
import { readLink } from "@/server/people";

export const metadata = { title: "Confirm your email" };

/** A button, not an automatic confirmation: mail scanners open links on their own. */
export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params,
    link = await readLink(getDb(), token, "verify");
  if (!link) {
    await onlySignedOut();
    return (
      <Alone
        title="This link no longer works"
        intro="It has expired or was already used. Sign in and we can send you a new one."
      >
        <LinkButton href="/login">Go to sign in</LinkButton>
      </Alone>
    );
  }
  return (
    <Alone title="Is this your email?" intro={link.email}>
      <ActionForm action={confirmEmail} submit="Yes, confirm it" inline wide>
        <input type="hidden" name="token" value={token} />
      </ActionForm>
    </Alone>
  );
}
