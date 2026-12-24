import Link from "next/link";
import { Door } from "@/components/door";
import { ActionForm, Field } from "@/components/form";
import { Icon } from "@/components/icons";
import { insidePath } from "@/lib/paths";
import { signIn } from "@/server/actions";
import { onlySignedOut } from "@/server/auth";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ confirmed?: string; to?: string }> }) {
  const { confirmed, to } = await searchParams,
    next = insidePath(to);
  await onlySignedOut(next);
  return (
    <Door
      title="Sign in"
      intro="Prudent’s team, investors and investees all sign in here. Your account decides which portal opens."
    >
      {confirmed && (
        <p role="status" className="say">
          <Icon name="check" size={18} className="mt-0.5" />
          Your email is confirmed. Sign in to carry on.
        </p>
      )}
      <ActionForm action={signIn} submit="Sign in" inline wide>
        {/* The page they were heading for, such as one linked from an email. */}
        {next !== "/" && <input type="hidden" name="to" value={next} />}
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <p className="-mt-1">
          <Link className="link" href="/forgot">
            Forgot your password?
          </Link>
        </p>
      </ActionForm>
      <p className="border-t border-line pt-5">
        New to Prudent?{" "}
        <Link className="link" href="/signup">
          Create an account
        </Link>
      </p>
    </Door>
  );
}
