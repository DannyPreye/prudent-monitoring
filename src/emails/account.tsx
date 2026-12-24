import { Link } from "react-email";
import { when } from "@/lib/format";
import { Act, color, Facts, Frame, Next, Note, Panel, PanelText, Say, Title } from "./frame";

type Person = { name: string };

export function ConfirmEmail({ name, url }: Person & { url: string }) {
  return (
    <Frame
      preview="Press one button to carry on setting up your account."
      why="You got this because someone signed up to Prudent Monitoring with this address. If it was not you, ignore this email. The account stays closed until the address is confirmed."
    >
      <Title>Confirm your email</Title>
      <Say>Hello {name}, confirm that this address is yours and you can carry on setting up your Prudent account.</Say>
      <Act url={url} label="Confirm my email" writtenOut />
      <Note>The link works once, for 24 hours.</Note>
      <Next
        steps={[
          "You tell Prudent about your business.",
          "Prudent checks that the business is real.",
          "Your first transaction appears in your dashboard.",
        ]}
      />
    </Frame>
  );
}

export function NewPassword({ name, url }: Person & { url: string }) {
  return (
    <Frame
      preview="The link works once, for 1 hour."
      why="If you did not ask for this, ignore this email. Your password stays the same."
    >
      <Title>Choose a new password</Title>
      <Say>
        Hello {name}, someone asked for a new password for your Prudent account. If it was you, choose one here.
      </Say>
      <Act url={url} label="Choose a new password" writtenOut />
      <Note>The link works once, for 1 hour. Saving a new password signs you out everywhere else.</Note>
    </Frame>
  );
}

export type Invitation = Person & {
  url: string;
  /** Who sent it. */
  by: string;
  /** The business they will belong to. Empty for Prudent's own team. */
  business: string | null;
  isAdmin: boolean;
};
export function Invite({ name, url, by, business, isAdmin }: Invitation) {
  const sees = business
    ? "Its own records, and nobody else’s"
    : isAdmin
      ? "Every record, and everyone’s accounts"
      : "Every record";
  return (
    <Frame
      preview={`${by} opened access for you. Choose a password to start.`}
      why={`You got this because ${by} entered this address. If you do not know Prudent, ignore this email.`}
    >
      <Title>{by} invited you to Prudent</Title>
      <Say>
        Hello {name}, Prudent counts financed goods in person, so investors and businesses work from the same checked
        facts.
      </Say>
      <Facts
        rows={[
          ["You are joining", business ?? "The Prudent team"],
          ["You will see", sees],
        ]}
      />
      <Act url={url} label="Open my account" writtenOut />
      <Note>You choose a password first. The link works once, for 3 days.</Note>
    </Frame>
  );
}

export function PasswordChanged({ name, at, forgotUrl }: Person & { at: Date; forgotUrl: string }) {
  return (
    <Frame
      preview="If this was you, there is nothing to do."
      why="We send this every time a password changes, so a change never happens without you knowing."
    >
      <Title>Your password was changed</Title>
      <Say>
        Hello {name}, the password for your Prudent account was changed on {when(at)} (Lagos time). Your other devices
        were signed out.
      </Say>
      <Say>If this was you, there is nothing to do.</Say>
      <Panel title="If this was not you" tone="risk">
        <PanelText>
          <Link href={forgotUrl} style={{ color: color.risk, fontWeight: 700, textDecoration: "underline" }}>
            Choose a new password
          </Link>{" "}
          now, then tell your contact at Prudent.
        </PanelText>
      </Panel>
    </Frame>
  );
}

export function Working() {
  return (
    <Frame
      preview="Prudent can send email from here."
      why="You got this because someone ran the email test for Prudent Monitoring."
    >
      <Title>Email is working</Title>
      <Say>If you can read this, Prudent can send invitations, password links and risk alerts.</Say>
    </Frame>
  );
}
