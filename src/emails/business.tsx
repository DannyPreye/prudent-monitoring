import { Act, Facts, Frame, Next, Panel, PanelText, Say, Title } from "./frame";

type Side = "investor" | "investee";

export type SignUp = {
  business: string;
  side: Side;
  sector: string | null;
  location: string | null;
  person: string;
  email: string;
  confirmed: boolean;
};
/** To Prudent's admins: a new business is waiting for them. */
export function BusinessWaiting({ name, url, signUp: s }: { name: string; url: string; signUp: SignUp }) {
  return (
    <Frame
      preview={`${s.person} signed up. Check that the business is real.`}
      why="You got this because you are an admin at Prudent Monitoring."
    >
      <Title>{s.business} wants to join</Title>
      <Say>
        Hello {name}, a new {s.side} signed up. They see no records, and cannot be used in a transaction, until someone
        at Prudent has checked the business.
      </Say>
      <Facts
        rows={[
          ["Signed up by", s.person],
          [
            "Email",
            <>
              {s.email}
              <br />
              <span style={{ fontWeight: 400 }}>{s.confirmed ? "Confirmed" : "Not confirmed"}</span>
            </>,
          ],
          [s.side === "investor" ? "Finances" : "Trades", s.sector ?? "Not given"],
          ["Based in", s.location ?? "Not given"],
        ]}
      />
      <Act url={url} label="Check the business" />
    </Frame>
  );
}

export function BusinessConfirmed({
  name,
  url,
  business,
  side,
}: {
  name: string;
  url: string;
  business: string;
  side: Side;
}) {
  return (
    <Frame
      preview="Your account is ready. Here is what happens next."
      why={`You got this because you signed up ${business} for Prudent Monitoring.`}
    >
      <Title>{business} is confirmed</Title>
      <Say>Hello {name}, Prudent has checked your business and your account is ready.</Say>
      <Act url={url} label="Go to my dashboard" />
      <Next
        steps={[
          side === "investor"
            ? "Prudent links your first investment to your account."
            : "Prudent opens your first transaction.",
          "You get an email when it is there.",
        ]}
      />
    </Frame>
  );
}

/** For someone who signed up on their own when their business already had a profile. */
export function BusinessConnected({ name, url, business }: { name: string; url: string; business: string }) {
  return (
    <Frame
      preview="Your account is ready."
      why={`You got this because you signed up to Prudent Monitoring as ${business}.`}
    >
      <Title>You are connected to {business}</Title>
      <Say>
        Hello {name}, Prudent has confirmed that you work with {business}. You now see the same records as your
        colleagues.
      </Say>
      <Act url={url} label="Go to my dashboard" />
    </Frame>
  );
}

export function BusinessDeclined({ name, business }: { name: string; business: string }) {
  return (
    <Frame
      preview="Your account has been switched off."
      why={`You got this because you signed up ${business} for Prudent Monitoring.`}
    >
      <Title>We could not confirm {business}</Title>
      <Say>
        Hello {name}, Prudent could not confirm that you act for {business}, so your account has been switched off.
      </Say>
      <Panel title="If you think this is a mistake">
        <PanelText>Speak to your contact at Prudent.</PanelText>
      </Panel>
    </Frame>
  );
}
