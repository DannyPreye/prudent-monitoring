import type { Mail } from "@/server/mail";
import { mails, type About, type Risk } from ".";

/** One of each email, about the fictional businesses in the sample data. For previews and tests only. */
export function samples(site = "https://prudent.example"): Record<string, Mail> {
  const link = `${site}/join/3q2-7wAAbbCCddEEffGGhhIIjjKKllMMnnOOppQQrrSS`,
    record = `${site}/transactions/0b7f2c1e-1111-4222-8333-444455556666?tab=risks`;
  const about = (side: "investor" | "investee"): About => ({
    ref: "PM-0001",
    owner: "Alpha Commodities",
    commodity: "Sesame",
    reader:
      side === "investor"
        ? { name: "Ada Obi", business: "Investor A", side }
        : { name: "Musa Bello", business: "Alpha Commodities", side },
  });
  const goods = { expectedTonnes: 100, verifiedTonnes: 80, dueTonnes: 100 };
  const short: Risk = {
    kind: "procurement_shortfall",
    severity: "high",
    title: "Procurement is 20% short",
    detail: "Prudent counted 80\u00A0t on 18 Dec 2026, against 100\u00A0t due. The agreed limit is 10%.",
    measured: 20,
    limit: 10,
    goods,
  };
  const price: Risk = {
    kind: "price_drop",
    severity: "watch",
    title: "Market price is down 14.3%",
    detail: "Kano market moved from 1 Dec 2026 to 24 Dec 2026. The agreed limit is 10%.",
    measured: 14.3,
    limit: 10,
    goods,
  };
  const late: Risk = {
    kind: "repayment_overdue",
    severity: "high",
    title: "₦80m is overdue",
    detail: "It was due back to Investor A on 26 Feb 2027, under contract INV-A/ALPHA/01.",
    measured: null,
    limit: null,
    goods,
  };
  const advice = {
    action: "Buy the missing 20 tonnes from the approved suppliers and send Prudent the receipts.",
    owner: "Alpha Commodities",
    dueOn: "2026-12-30",
  };
  return {
    verify: mails.verify("bola@farm.example", "Bola Ade", link.replace("join", "verify")),
    reset: mails.reset("bola@farm.example", "Bola Ade", link),
    invite: mails.invite("musa@alpha.example", {
      name: "Musa Bello",
      url: link,
      by: "Tola Adeyemi",
      business: "Alpha Commodities",
      isAdmin: false,
    }),
    "invite-prudent": mails.invite("ngozi@prudent.example", {
      name: "Ngozi Eze",
      url: link,
      by: "Tola Adeyemi",
      business: null,
      isAdmin: true,
    }),
    changed: mails.changed("bola@farm.example", "Bola Ade", `${site}/forgot`, new Date("2026-12-24T09:05:00Z")),
    working: mails.working("bola@farm.example"),
    "business-waiting": mails.businessWaiting("tola@prudent.example", "Tola Adeyemi", `${site}/businesses/1`, {
      business: "Bola Farms",
      side: "investee",
      sector: "Sesame and soybeans",
      location: "Kano",
      person: "Bola Ade",
      email: "bola@farm.example",
      confirmed: true,
    }),
    confirmed: mails.confirmed("bola@farm.example", "Bola Ade", site, "Bola Farms", "investee"),
    connected: mails.connected("ada@investor-a.example", "Ada Obi", site, "Investor A"),
    declined: mails.declined("bola@farm.example", "Bola Ade", "Bola Farms"),
    opened: mails.opened("ada@investor-a.example", record, about("investor"), {
      title: "Sesame for export, 2026 season",
      tonnes: 100,
      financed: 10_000_000_000,
      first: { title: "Full volume in warehouse", dueOn: "2026-12-31" },
    }),
    "risk-volume": mails.risk("ada@investor-a.example", record, about("investor"), short),
    "risk-price": mails.risk("musa@alpha.example", record, about("investee"), price, {
      action: "Agree the selling price with the buyer now, while it still covers what the goods cost.",
      owner: "Alpha Commodities",
      dueOn: "2026-12-29",
    }),
    "risk-late": mails.risk("musa@alpha.example", record, about("investee"), late),
    advice: mails.advice("musa@alpha.example", record, about("investee"), short, advice),
  };
}
