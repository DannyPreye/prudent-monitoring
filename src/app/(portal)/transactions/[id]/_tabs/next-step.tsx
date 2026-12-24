import type { IconName } from "@/components/icons";
import { Icon } from "@/components/icons";
import { LinkButton } from "@/components/ui";
import { daysTo, inDays } from "@/lib/format";
import type { TransactionDetail } from "@/server/queries";

type Next = { icon: IconName; text: string; href?: string; label?: string };

/** The one thing that moves this transaction forward now. “Write a report” has no button here: it is always at the top of the page. */
function nextFor(t: TransactionDetail): Next {
  const at = `/transactions/${t.id}`,
    alert = t.allAlerts.find((a) => a.status === "open");
  const verified = t.reports.find((r) => r.status === "verified"),
    draft = t.reports.find((r) => r.status === "draft");
  const repaid = t.investors.find((i) => !i.endedAt && !i.outstanding),
    step = t.milestones.find((m) => !m.done);
  if (alert)
    return {
      icon: "alert",
      text: `“${alert.title}” has no recommendation yet.`,
      href: `${at}?tab=risks&do=recommend&alert=${alert.id}`,
      label: "Recommend an action",
    };
  if (verified)
    return {
      icon: "send",
      text: `“${verified.title}” is verified and ready to publish.`,
      href: `${at}/reports/${verified.id}`,
      label: "Publish it",
    };
  if (draft)
    return {
      icon: "edit",
      text: `“${draft.title}” is still a draft.`,
      href: `${at}/reports/${draft.id}`,
      label: "Check and verify",
    };
  if (!t.outstanding && !repaid)
    return { icon: "check", text: "The contract is repaid and access has ended. There is nothing to do here." };
  if (!t.reports.length && t.outstanding)
    return {
      icon: "report",
      text: "No report yet. Write one after the first visit, so both parties can see what was counted.",
    };
  if (repaid)
    return {
      icon: "lock",
      text: `${repaid.name} has been repaid in full. You can end their access when the contract closes.`,
      href: `${at}?tab=money`,
      label: "See the money",
    };
  if (step)
    return {
      icon: "calendar",
      text: `“${step.title}” is due ${daysTo(step.dueOn) < 0 ? `and overdue, ${inDays(step.dueOn)}` : inDays(step.dueOn)}. A published report confirms it.`,
    };
  return { icon: "check", text: "Every milestone is confirmed. There is nothing to do here." };
}

export function NextStep({ t }: { t: TransactionDetail }) {
  const n = nextFor(t);
  return (
    <section
      aria-label="Next step"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-rail py-3.5 pr-3.5 pl-5 text-white"
    >
      <Icon name={n.icon} className="text-sun" />
      <p className="min-w-0 flex-1 basis-60">
        <span className="font-[620]">Next:</span> {n.text}
      </p>
      {n.href && (
        <LinkButton href={n.href} second small className="max-sm:w-full">
          {n.label}
        </LinkButton>
      )}
    </section>
  );
}
