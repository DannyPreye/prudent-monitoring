import { z } from "zod";
import { day, today } from "./format";

/** Every rule for what people may type, in words that say what to do. The server decides with these; forms use them to warn early. */
const words = (missing: string, most = 200) =>
  z.string({ error: missing }).trim().min(1, missing).max(most, `Use ${most} characters or fewer.`);
const isoDate = (missing: string) => z.iso.date({ error: missing });
const isDate = (d: unknown): d is string => z.iso.date().safeParse(d).success;
const pastDate = (missing: string) => isoDate(missing).refine((d) => d <= today(), "This date is in the future.");
const optional = <T extends z.ZodType>(t: T) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), t.optional());

/** Accepts "50,000,000" and "₦50,000,000" as well as plain digits. */
const plain = (v: unknown) => (typeof v === "string" ? v.replace(/[₦,\s]/g, "") || undefined : v);
const figure = (missing: string) => z.coerce.number({ error: missing });
const TOO_BIG = "This is too large. Check the zeros.";
/** People type naira; we keep kobo. */
const naira = (missing: string) =>
  z.preprocess(
    plain,
    figure(missing)
      .positive("This must be more than zero.")
      .max(1e12, TOO_BIG)
      .transform((n) => Math.round(n * 100)),
  );
const percent = () =>
  z.preprocess(
    plain,
    figure("Enter a limit from 0.1 to 100.")
      .min(0.1, "Enter a limit from 0.1 to 100.")
      .max(100, "Enter a limit from 0.1 to 100."),
  );
const volume = (missing: string) =>
  z.preprocess(plain, figure(missing).min(0, "This cannot be below zero.").max(1e8, TOO_BIG));
const someVolume = (missing: string) =>
  z.preprocess(plain, figure(missing).positive("This must be more than zero.").max(1e8, TOO_BIG));

export const organisationInput = z.object({
  kind: z.enum(["investor", "investee"]),
  name: words("Enter the name of the business.", 120),
  sector: optional(z.string().trim().max(80, "Use 80 characters or fewer.")),
  location: optional(z.string().trim().max(120, "Use 120 characters or fewer.")),
  contactName: optional(z.string().trim().max(120, "Use 120 characters or fewer.")),
  contactEmail: optional(z.email("Enter a valid email address.")),
});
export const commodityInput = z.object({
  name: words("Name the commodity.", 60),
  benchmark: words("Say what the price describes.", 120),
});
export const priceInput = z.object({
  commodityId: z.uuid("Choose the commodity."),
  price: z.preprocess(
    plain,
    figure("Enter the price in figures.").positive("This must be more than zero.").max(1e12, TOO_BIG),
  ),
  currency: z.enum(["NGN", "USD"]),
  unit: z.enum(["kg", "tonne"]),
  source: words("Say where the price came from.", 80),
  sourceUrl: z.url({ protocol: /^https?$/, error: "Paste the full link to the source." }),
  asOf: pastDate("Choose the date of the price."),
});

/** What the parties agreed. Used when a transaction is opened and when the agreement changes. */
const agreement = {
  title: words("Give the transaction a short title.", 120),
  activity: words("Describe the commercial activity.", 1000),
  startsOn: isoDate("Choose the start date."),
  endsOn: isoDate("Choose the end date."),
  expectedTonnes: someVolume("Enter the agreed volume in figures."),
  buyPerTonne: optional(naira("Enter the buying price in figures.")),
  sellPerTonne: optional(naira("Enter the selling price in figures.")),
  shortfallThresholdPct: percent().default(10),
  priceDropThresholdPct: percent().default(10),
  milestones: z
    .array(
      z.object({
        id: optional(z.uuid()),
        title: words("Say what has to happen.", 120),
        dueOn: isoDate("Choose a date."),
      }),
    )
    .min(1, "Add at least one milestone.")
    .max(20, "Use 20 milestones or fewer."),
};
const contract = {
  investorId: z.uuid("Choose the investor."),
  contractRef: words("Enter the contract reference.", 60),
  principal: naira("Enter the capital deployed in figures."),
};
/** Checked as soon as both dates are there, even while other answers are missing. */
const datesInOrder = {
  path: ["endsOn"],
  message: "The end date is before the start date.",
  when: ({ value }: { value: unknown }) => {
    const v = value as { startsOn?: unknown; endsOn?: unknown };
    return !!v.startsOn && !!v.endsOn;
  },
};
type Dated = { startsOn: string; endsOn: string; milestones: { dueOn: string }[] };
/** A milestone outside the agreement would sit off its timeline, and could be overdue before the work starts. */
const milestonesInside = ({ startsOn, endsOn, milestones }: Dated, ctx: z.RefinementCtx) =>
  milestones.forEach((m, i) => {
    if (!isDate(m?.dueOn) || (m.dueOn >= startsOn && m.dueOn <= endsOn)) return;
    const message =
      m.dueOn < startsOn
        ? `This is before the agreement starts, on ${day(startsOn)}.`
        : `This is after the agreement ends, on ${day(endsOn)}.`;
    ctx.addIssue({ code: "custom", path: ["milestones", i, "dueOn"], message });
  });
/** Also checked while other answers are missing, once the dates of the agreement make sense. */
const onceDated = {
  when: ({ value }: { value: unknown }) => {
    const v = value as Partial<Dated>;
    return isDate(v.startsOn) && isDate(v.endsOn) && v.startsOn <= v.endsOn && Array.isArray(v.milestones);
  },
};
export const transactionInput = z
  .object({
    ...agreement,
    ...contract,
    ownerId: z.uuid("Choose the investee."),
    commodityId: z.uuid("Choose the commodity."),
  })
  .refine((v) => v.endsOn >= v.startsOn, datesInOrder)
  .superRefine(milestonesInside, onceDated);
export const agreementInput = z
  .object({ ...agreement, reason: words("Say why the agreement is changing.", 500) })
  .refine((v) => v.endsOn >= v.startsOn, datesInOrder)
  .superRefine(milestonesInside, onceDated);
export const investorInput = z.object({
  ...contract,
  transactionId: z.uuid(),
  effectiveFrom: isoDate("Choose the date the contract starts."),
});

export const reportInput = z.object({
  title: words("Give the report a title.", 120),
  visitedOn: pastDate("Choose the date of the visit."),
  location: words("Say where the visit took place.", 160),
  findings: words("Write down what you found.", 6000),
  tonnesToDate: optional(volume("Enter the tonnes counted in figures.")),
  tonnesDueByVisit: optional(someVolume("Enter the tonnes due in figures.")),
  milestoneIds: z.array(z.uuid()).max(20).default([]),
});
export const repaymentInput = z.object({
  mandateId: z.uuid("Choose the investor."),
  amount: naira("Enter the amount in figures."),
  reference: words("Enter the bank reference.", 80),
  paidOn: pastDate("Choose the date it was paid."),
});
export const recommendationInput = z.object({
  alertId: z.uuid(),
  action: words("Say what should happen.", 1000),
  owner: words("Choose who acts.", 120),
  dueOn: optional(isoDate("Choose a date.")),
});
export const manualAlertInput = z.object({
  title: words("Name the risk.", 120),
  detail: words("Say what you know about it.", 1000),
  severity: z.enum(["watch", "high", "critical"]),
});
