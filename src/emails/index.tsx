import type { Mail } from "@/server/mail";
import { ConfirmEmail, Invite, NewPassword, PasswordChanged, Working, type Invitation } from "./account";
import { BusinessConfirmed, BusinessConnected, BusinessDeclined, BusinessWaiting, type SignUp } from "./business";
import {
  LEVEL,
  RiskAdvice,
  RiskFound,
  TransactionOpened,
  type About,
  type Advice,
  type Opening,
  type Risk,
} from "./record";

export type { About, Advice, Opening, Risk, SignUp };

/** Every email the app sends. Subjects say what happened, so people can find them again later. */
export const mails = {
  verify: (to: string, name: string, url: string): Mail => ({
    kind: "verify",
    to,
    url,
    subject: "Confirm your email",
    body: <ConfirmEmail name={name} url={url} />,
  }),
  reset: (to: string, name: string, url: string): Mail => ({
    kind: "reset",
    to,
    url,
    subject: "Choose a new password",
    body: <NewPassword name={name} url={url} />,
  }),
  invite: (to: string, i: Invitation): Mail => ({
    kind: "invite",
    to,
    url: i.url,
    subject: "You are invited to Prudent Monitoring",
    body: <Invite {...i} />,
  }),
  changed: (to: string, name: string, forgotUrl: string, at = new Date()): Mail => ({
    kind: "changed",
    to,
    subject: "Your password was changed",
    body: <PasswordChanged name={name} at={at} forgotUrl={forgotUrl} />,
  }),
  working: (to: string): Mail => ({ kind: "working", to, subject: "Email is working", body: <Working /> }),

  businessWaiting: (to: string, name: string, url: string, signUp: SignUp): Mail => ({
    kind: "business waiting",
    to,
    url,
    subject: `${signUp.business} is waiting for your check`,
    body: <BusinessWaiting name={name} url={url} signUp={signUp} />,
  }),
  confirmed: (to: string, name: string, url: string, business: string, side: "investor" | "investee"): Mail => ({
    kind: "confirmed",
    to,
    url,
    subject: `${business} is confirmed`,
    body: <BusinessConfirmed name={name} url={url} business={business} side={side} />,
  }),
  connected: (to: string, name: string, url: string, business: string): Mail => ({
    kind: "connected",
    to,
    url,
    subject: `You are connected to ${business}`,
    body: <BusinessConnected name={name} url={url} business={business} />,
  }),
  declined: (to: string, name: string, business: string): Mail => ({
    kind: "declined",
    to,
    subject: `We could not confirm ${business}`,
    body: <BusinessDeclined name={name} business={business} />,
  }),

  opened: (to: string, url: string, about: About, opening: Opening): Mail => ({
    kind: "opened",
    to,
    url,
    subject:
      about.reader.side === "investor"
        ? `You can now follow ${about.owner}`
        : `Your ${about.commodity.toLowerCase()} transaction is open`,
    body: <TransactionOpened about={about} opening={opening} url={url} />,
  }),
  risk: (to: string, url: string, about: About, risk: Risk, advice?: Advice): Mail => ({
    kind: "risk",
    to,
    url,
    subject: `${LEVEL[risk.severity]}: ${risk.title}, ${about.owner}`,
    body: <RiskFound about={about} risk={risk} advice={advice} url={url} />,
  }),
  advice: (to: string, url: string, about: About, risk: Risk, advice: Advice): Mail => ({
    kind: "advice",
    to,
    url,
    subject: `What Prudent recommends: ${about.owner}, ${about.ref}`,
    body: <RiskAdvice about={about} risk={risk} advice={advice} url={url} />,
  }),
};
