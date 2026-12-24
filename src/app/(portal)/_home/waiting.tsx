import { Icon } from "@/components/icons";
import { Card, LinkButton, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import type { Viewer } from "@/server/access";
import { getOwnBusiness } from "@/server/queries";

/** What a new client sees until Prudent has opened something for them. */
export async function Waiting({ viewer }: { viewer: Viewer }) {
  const org = await getOwnBusiness(getDb(), viewer), checked = !!org?.checkedAt, investor = viewer.role === "investor";
  const steps = [
    { title: "You set up your account", note: "Done", state: "done" },
    { title: "Prudent checks your business", note: checked ? "Done" : "They will use the email you signed up with if they need anything", state: checked ? "done" : "now" },
    { title: investor ? "Prudent links your first investment" : "Prudent opens your first transaction", note: investor ? "You will see where your money is and what has been counted" : "You will see your goods, repayments and milestones", state: checked ? "now" : "next" },
  ];
  return (
    <>
      <PageHead title={checked ? "You are ready to go" : "You are signed up"} sub={checked ? `Prudent has confirmed ${org!.name}. There is nothing you need to do.` : `Prudent is checking ${org?.name ?? "your business"}. There is nothing you need to do.`} />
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
