import { notFound } from "next/navigation";
import { DrawerButton } from "@/components/drawer";
import { Emblem } from "@/components/emblem";
import { RepaymentForm } from "@/components/forms";
import { HealthChip } from "@/components/status";
import { Tabs, type Tab } from "@/components/tabs";
import { ToastOnLoad } from "@/components/toaster";
import { LinkButton, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { plural } from "@/lib/format";
import { health } from "@/lib/signals";
import { requireViewer } from "@/server/auth";
import { getTransaction, listOrganisations } from "@/server/queries";
import { AgreementTab } from "./_tabs/agreement";
import { HistoryTab } from "./_tabs/history";
import { MoneyTab } from "./_tabs/money";
import { NextStep } from "./_tabs/next-step";
import { OverviewTab } from "./_tabs/overview";
import { PricesTab } from "./_tabs/prices";
import { ReportsTab } from "./_tabs/reports";
import { RisksTab } from "./_tabs/risks";

export const metadata = { title: "Transaction" };
type Asked = { published?: string; opened?: string; changed?: string };

export default async function TransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Asked>;
}) {
  const v = await requireViewer(),
    staff = v.role === "prudent",
    asked = await searchParams;
  const [t, orgs] = await Promise.all([
    getTransaction(getDb(), v, (await params).id),
    staff ? listOrganisations(getDb()) : [],
  ]);
  if (!t) notFound();
  const open = t.allAlerts.filter((a) => a.status !== "resolved").length,
    owing = t.investors.filter((i) => i.outstanding > 0 && !i.endedAt);
  const waiting = staff ? t.reports.filter((r) => r.status === "draft" || r.status === "verified").length : 0;
  const newInvestors = orgs
    .filter((o) => o.kind === "investor" && o.checkedAt && !t.investors.some((i) => i.investorId === o.id))
    .map(({ id, name }) => ({ id, name }));
  const tabs: Tab[] = [
    { id: "overview", label: "Overview" },
    { id: "reports", label: "Reports", count: waiting },
    { id: "risks", label: "Risks", count: open, hot: true },
    { id: "money", label: "Money" },
    { id: "prices", label: "Prices" },
    { id: "agreement", label: "Agreement" },
    { id: "history", label: "History" },
  ];
  const readers = [t.owner.name, ...t.investors.filter((i) => !i.endedAt).map((i) => i.name)].join(" and ");
  return (
    <>
      {asked.published && (
        <ToastOnLoad
          param="published"
          message={`Published. ${readers} can see it now. ${open ? `${plural(open, "alert")} open.` : "Nothing is outside the agreed limits."}`}
        />
      )}
      {asked.opened && <ToastOnLoad param="opened" message={`The record is open. ${readers} can see it.`} />}
      {asked.changed && (
        <ToastOnLoad param="changed" message="Agreement changed. The old terms are kept in the history." />
      )}
      <PageHead
        back={{ href: "/transactions", label: "All transactions" }}
        lead={<Emblem slug={t.commodity.slug} size={56} />}
        title={t.title}
        sub={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span>
              {t.owner.name}, {t.commodity.name.toLowerCase()}, <span className="whitespace-nowrap">{t.ref}</span>
            </span>
            <HealthChip is={health(t)} />
          </span>
        }
        actions={
          staff && (
            <>
              {owing.length > 0 && (
                <DrawerButton label="Record a repayment" icon="money" look="second" opensOn={{ do: "repayment" }}>
                  <RepaymentForm investors={owing.map(({ id, name, outstanding }) => ({ id, name, outstanding }))} />
                </DrawerButton>
              )}
              <LinkButton href={`/transactions/${t.id}/reports/new`} icon="edit">
                Write a report
              </LinkButton>
            </>
          )
        }
      />
      {staff && <NextStep t={t} />}
      <Tabs tabs={tabs}>
        <OverviewTab key="overview" t={t} viewer={v} />
        <ReportsTab key="reports" t={t} staff={staff} />
        <RisksTab key="risks" t={t} staff={staff} />
        <MoneyTab key="money" t={t} viewer={v} newInvestors={newInvestors} />
        <PricesTab key="prices" t={t} staff={staff} />
        <AgreementTab key="agreement" t={t} viewer={v} />
        <HistoryTab key="history" t={t} staff={staff} />
      </Tabs>
    </>
  );
}
