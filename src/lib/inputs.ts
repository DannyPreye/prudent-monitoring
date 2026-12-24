import { z } from "zod";
import { today } from "./format";

/** Every rule for what people may type. The server decides with these; forms use them to warn early. */
const text = (label: string, maxLen = 200) =>
  z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(maxLen, `${label} is too long.`);
const isoDate = (label: string) => z.string({ error: `${label} needs a date.` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} needs a date.`);
const pastDate = (label: string) => isoDate(label).refine((d) => d <= today(), `The ${label.toLowerCase()} is in the future.`);
const optional = <T extends z.ZodType>(t: T) => z.preprocess((v) => (v === "" || v == null ? undefined : v), t.optional());

/** Accepts "50,000,000" and "₦50,000,000" as well as plain digits. */
const plainNumber = (v: unknown) => (typeof v === "string" ? v.replace(/[₦,\s]/g, "") : v);
const number = (label: string) => z.coerce.number({ error: `${label} must be a number.` });
/** People type naira; we keep kobo. */
const naira = (label: string) =>
  z.preprocess(plainNumber, number(label).positive(`${label} must be more than zero.`).max(1e12, `${label} is too large.`).transform((n) => Math.round(n * 100)));
const percent = (label: string) =>
  z.preprocess(plainNumber, number(label).min(0.1, `${label} must be at least 0.1%.`).max(100, `${label} cannot be over 100%.`));
const volume = (label: string) =>
  z.preprocess(plainNumber, number(label).min(0, `${label} cannot be negative.`).max(1e8, `${label} is too large.`));
const someVolume = (label: string) =>
  z.preprocess(plainNumber, number(label).positive(`${label} must be more than zero.`).max(1e8, `${label} is too large.`));

export const organisationInput = z.object({
  kind: z.enum(["investor", "investee"]),
  name: text("Name", 120),
  sector: optional(z.string().trim().max(80)),
  location: optional(z.string().trim().max(120)),
  contactName: optional(z.string().trim().max(120)),
  contactEmail: optional(z.email("Enter a valid contact email.")),
});
export const commodityInput = z.object({ name: text("Name", 60), benchmark: text("What the price describes", 120) });

/** What the parties agreed. Used when a transaction is opened and when the agreement changes. */
const agreement = {
  title: text("Title", 120),
  activity: text("Commercial activity", 1000),
  startsOn: isoDate("Start"),
  endsOn: isoDate("End"),
  expectedTonnes: someVolume("Agreed volume"),
  buyPerTonne: optional(naira("Buying price")),
  sellPerTonne: optional(naira("Selling price")),
  shortfallThresholdPct: percent("Shortfall limit").default(10),
  priceDropThresholdPct: percent("Price drop limit").default(10),
  milestones: z
    .array(z.object({ id: optional(z.uuid()), title: text("Milestone", 120), dueOn: isoDate("Milestone") }))
    .min(1, "Add at least one milestone.")
    .max(20, "Use 20 milestones or fewer."),
};
const contract = { investorId: z.uuid("Choose the investor."), contractRef: text("Contract reference", 60), principal: naira("Capital deployed") };
/** Checked as soon as both dates are there, even while other answers are missing. */
const datesInOrder = {
  path: ["endsOn"],
  message: "The end date is before the start date.",
  when: ({ value }: { value: unknown }) => {
    const v = value as { startsOn?: unknown; endsOn?: unknown };
    return !!v.startsOn && !!v.endsOn;
  },
};
export const transactionInput = z
  .object({ ...agreement, ...contract, ownerId: z.uuid("Choose the investee."), commodityId: z.uuid("Choose the commodity.") })
  .refine((v) => v.endsOn >= v.startsOn, datesInOrder);
export const agreementInput = z.object({ ...agreement, reason: text("Reason", 500) }).refine((v) => v.endsOn >= v.startsOn, datesInOrder);
export const investorInput = z.object({ ...contract, transactionId: z.uuid(), effectiveFrom: isoDate("Start") });

export const reportInput = z.object({
  title: text("Title", 120),
  visitedOn: pastDate("Visit date"),
  location: text("Location", 160),
  findings: text("Findings", 6000),
  tonnesToDate: optional(volume("Tonnes counted")),
  tonnesDueByVisit: optional(someVolume("Tonnes due by this visit")),
  milestoneIds: z.array(z.uuid()).max(20).default([]),
});
export const repaymentInput = z.object({
  mandateId: z.uuid("Choose the investor."),
  amount: naira("Amount"),
  reference: text("Bank reference", 80),
  paidOn: pastDate("Payment date"),
});
export const recommendationInput = z.object({
  alertId: z.uuid(),
  action: text("Recommendation", 1000),
  owner: text("Who acts", 120),
  dueOn: optional(isoDate("Due date")),
});
export const manualAlertInput = z.object({ title: text("Risk", 120), detail: text("Detail", 1000), severity: z.enum(["watch", "high", "critical"]) });
