import { Icon } from "@/components/icons";
import { Card, LinkButton, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { day } from "@/lib/format";
import type { Viewer } from "@/server/access";
import { currentPerson } from "@/server/auth";
import { getOwnBusiness } from "@/server/queries";

/** What a client sees while there is no record they can open: before the first one, or after the last contract has ended. */
export async function Waiting({ viewer }: { viewer: Viewer }) {
  const [org, me] = await Promise.all([getOwnBusiness(getDb(), viewer), currentPerson()]), checked = !!org?.checkedAt, investor = viewer.role === "investor", before = !!org?.contracts;
  const told = me?.emailVerified ? `You will get an email at ${me.email} when it is done.` : "This page changes when it is done.";
  const steps = before ? [
    { title: "Your last contract ended", note: "It was repaid in full, so its record is no longer shared with you", state: "done" },
    { title: "Prudent links your next investment", note: "It will appear here as soon as the record is open", state: "now" },
  ] : [
    { title: "You set up your account", note: "Done", state: "done" },
    { title: "Prudent checks your business", note: checked ? "Done" : `Sent to the Prudent team on ${day(org!.createdAt)}. Someone there confirms that ${org!.name} is real and that you act for it. ${told}`, state: checked ? "done" : "now" },
    { title: investor ? "Prudent links your first investment" : "Prudent opens your first transaction", note: investor ? "You will see where your money is and what has been counted" : "You will see your goods, repayments and milestones", state: checked ? "now" : "next" },
  ];
  return (
    <>
      <PageHead title={before ? "You have no open investments" : checked ? "You are ready to go" : "You are signed up"} sub={before ? "Everything you financed has been repaid." : checked ? `Prudent has confirmed ${org!.name}. There is nothing you need to do.` : `Prudent is checking ${org?.name ?? "your business"}. There is nothing you need to do.`} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)]">
        <Card title="What happens next">
          <ol className="time">
            {steps.map((s) => <li key={s.title} className={s.state === "done" ? "done" : ""} aria-current={s.state === "now" ? "step" : undefined}><span className={s.state === "now" ? "font-[620]" : ""}>{s.title}</span><p className="meta">{s.note}</p></li>)}
          </ol>
        </Card>
        <Card title="While you wait"><p className="mb-4 text-soft">See today’s prices for the commodities Prudent follows.</p><LinkButton href="/market" second>See prices <Icon name="right" size={16} /></LinkButton></Card>
      </div>
    </>
  );
}
