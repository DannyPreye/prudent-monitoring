import { describe, expect, it } from "vitest";
import {
  change,
  isStale,
  margin,
  position,
  priceExposure,
  procurementRisk,
  repaymentRisk,
  toPerTonne,
} from "@/lib/calc";
import { inDays, naira, over, pct, today } from "@/lib/format";
import { repaymentInput, transactionInput } from "@/lib/inputs";
import { concentration, earlySigns, health } from "@/lib/signals";
import { parseMansa, parseMetalCharts, parseNinjas, parseYahoo } from "@/market/feeds";

describe("figures", () => {
  it("works out exposure", () => expect(position(100, 20)).toMatchObject({ outstanding: 80, repaidPct: 20 }));
  it("flags a 20% shortfall against a 10% limit", () =>
    expect(procurementRisk(100, 80, 10)).toEqual({ pct: 20, severity: "high" }));
  it("does not flag a shortfall exactly at the limit, or a surplus", () => {
    expect(procurementRisk(100, 90, 10)).toBeNull();
    expect(procurementRisk(100, 120, 10)).toBeNull();
  });
  it("works out margin", () => expect(margin(1_000_000, 1_250_000)).toEqual({ perTonne: 250_000, pct: 20 }));
  it("converts units to tonnes", () => {
    expect(toPerTonne(1400, "kg", "sesame")).toBe(1_400_000);
    expect(toPerTonne(12.84, "bushel", "soybeans")).toBeCloseTo(471.79, 1);
    expect(() => toPerTonne(1, "bushel", "sesame")).toThrow();
    expect(() => toPerTonne(1, "barrel", "sesame")).toThrow();
  });
  it("knows when a price is old", () => {
    const now = new Date("2026-12-23");
    expect(isStale(new Date("2026-12-22"), now, 4)).toBe(false);
    expect(isStale(new Date("2026-12-01"), now, 4)).toBe(true);
  });
  it("writes naira the short way", () => {
    expect(naira(13_000_000_000)).toBe("₦130m");
    expect(naira(125_000_000_000)).toBe("₦1.25bn");
  });
});
describe("price feeds", () => {
  it("reads Yahoo and skips empty days", () => {
    const q = parseYahoo({
      chart: {
        result: [
          {
            meta: { currency: "USX" },
            timestamp: [1798000000, 1798086400],
            indicators: { quote: [{ close: [1284, null] }] },
          },
        ],
      },
    });
    expect(q).toHaveLength(1);
    expect(q[0].asOf.toISOString()).toMatch(/T00:00:00/);
  });
  it("reads Mansa and dates a monthly average to the month end", () =>
    expect(
      parseMansa({
        data: [
          { symbol: "SOYBEAN", price: 445.17, unit: "USD per metric ton", as_of: "2026-11" },
          { symbol: "GOLD", price: 1, unit: "USD per troy oz", as_of: "2026-11" },
        ],
      }),
    ).toMatchObject([{ slug: "soybeans", currency: "USD", unit: "metric ton", asOf: new Date("2026-11-30") }]));
  it("reads API Ninjas", () =>
    expect(parseNinjas({ price: 1280, updated: 1798000000, currency_unit: "USX", unit: "bushel" })[0]).toMatchObject({
      price: 1280,
      currency: "USX",
    }));
  it("finds lithium and refuses a reply without it", () => {
    expect(
      parseMetalCharts({
        data: [
          { symbol: "XAU", price: 1 },
          { symbol: "LC", price: 13908, unit: "mt", timestamp: "2026-12-23T00:00:00Z" },
        ],
      })[0].price,
    ).toBe(13908);
    expect(() => parseMetalCharts({ data: [] })).toThrow();
  });
});
describe("what the market means", () => {
  const at = (day: number, value: number) => ({ at: new Date(Date.UTC(2026, 11, day)), value });
  it("measures a move only when there is an earlier price", () => {
    expect(change([at(1, 200), at(20, 180)], 19)).toEqual({ pct: -10, days: 19, since: null });
    expect(change([at(1, 200)], 30)).toBeNull();
    expect(change([], 30)).toBeNull();
  });
  it("ignores prices from before the period", () =>
    expect(change([at(1, 999), at(15, 100), at(20, 90)], 7)).toEqual({ pct: -10, days: 7, since: null }));
  it("says where it starts from while a source is newer than the period", () => {
    const c = change([at(23, 200), at(24, 190)], 30)!;
    expect(c.pct).toBe(-5);
    expect(over(c)).toBe("since 23 Dec 2026");
    expect(over(change([at(1, 200), at(23, 200), at(24, 190)], 7)!)).toBe("in 7 days");
  });
  it("works out value, profit and how far a price can fall", () =>
    expect(priceExposure(80, 100_000_000, 140_000_000)).toEqual({
      value: 11_200_000_000,
      profit: 3_200_000_000,
      cushionPct: 28.57,
      tenPctFall: 1_120_000_000,
    }));
});
describe("late repayments", () => {
  it("starts the day after the money was due, and turns critical after 30 days", () =>
    expect([-5, 0, 1, 30, 31].map(repaymentRisk)).toEqual([null, null, "high", "high", "critical"]));
});
describe("early signs", () => {
  const soon = (days: number) => new Date(Date.parse(today()) + days * 86_400_000).toISOString().slice(0, 10);
  const trade = {
    id: "t",
    endsOn: soon(90),
    outstanding: 1,
    expectedTonnes: 100,
    verifiedTonnes: 95 as number | null,
    dueTonnes: 100,
    buyPerTonne: 100,
    sellPerTonne: 200,
    shortfallThresholdPct: 10,
    priceDropThresholdPct: 10,
    commodity: { name: "Sesame" },
    milestones: [{ id: "m", title: "Stock in", dueOn: soon(7), done: false }],
  };
  const market = (naira: number, from = naira) => ({
    stale: false,
    nairaPerTonne: naira / 100,
    commodity: { comparable: true },
    latest: { perTonne: naira, perTonneCurrency: "NGN" },
    series: [
      { at: new Date(Date.now() - 10 * 86_400_000), value: from },
      { at: new Date(), value: naira },
    ],
  });
  const keys = (...a: Parameters<typeof earlySigns>) => earlySigns(...a).map((x) => x.key.split(":")[0]);
  it("notices a near deadline and a small shortfall", () => expect(keys(trade)).toEqual(["due", "short"]));
  it("notices money that is due back soon, and leaves late money to the alerts", () => {
    const calm = { ...trade, outstanding: 5_000_000, verifiedTonnes: 100, milestones: [] };
    expect(earlySigns({ ...calm, endsOn: soon(5) }).map((x) => x.title)).toEqual(["₦50,000 is due back in 5 days"]);
    expect(keys({ ...calm, endsOn: soon(-1) })).toEqual([]);
    expect(keys({ ...calm, endsOn: soon(5), outstanding: 0 })).toEqual([]);
  });
  it("says nothing about a contract that is fully repaid", () => {
    expect(keys({ ...trade, outstanding: 0 }, market(90))).toEqual([]);
  });
  it("leaves anything past the limit to the alerts", () =>
    expect(keys({ ...trade, verifiedTonnes: 80 })).toEqual(["due"]));
  it("notices prices that fell, or sit under the plan or the cost", () => {
    const calm = { ...trade, verifiedTonnes: 100, milestones: [] };
    expect(keys(calm, market(210, 228))).toEqual(["falling"]);
    expect(keys(calm, market(150))).toEqual(["plan"]);
    expect(keys(calm, market(90))).toEqual(["loss"]);
    expect(keys(calm, { ...market(90), stale: true })).toEqual([]);
  });
  it("notices when one business holds most of the money", () => {
    const of = (name: string, outstanding: number) => ({ id: name, outstanding, owner: { name } });
    expect(concentration([of("Alpha", 80), of("Horizon", 50)])?.title).toContain("62%");
    expect(concentration([of("Alpha", 50), of("Horizon", 50)])).toBeNull();
    expect(concentration([of("Alpha", 80)])).toBeNull();
  });
  it("sums up a transaction in one word", () => {
    expect(health({ alerts: [{ severity: "watch" }, { severity: "high" }], outstanding: 1, verifiedTonnes: 1 })).toBe(
      "high",
    );
    expect(health({ alerts: [], outstanding: 0, verifiedTonnes: 1 })).toBe("repaid");
    expect(health({ alerts: [], outstanding: 1, verifiedTonnes: null })).toBe("uncounted");
  });
});
describe("showing amounts", () => {
  it("puts the minus sign before the currency", () => {
    expect([naira(-3_833_400), naira(-250_000_000), pct(-5.8)]).toEqual(["−₦38,334", "−₦2.5m", "−5.8%"]);
  });
});
describe("typing amounts and dates", () => {
  it("accepts commas and the naira sign", () => {
    const base = { mandateId: "5f0f7a3e-3f0c-4a53-9a52-0d6b0a1d8c11", reference: "R", paidOn: "2026-12-01" };
    expect(repaymentInput.parse({ ...base, amount: "₦50,000,000" }).amount).toBe(5_000_000_000);
    expect(() => repaymentInput.parse({ ...base, amount: "fifty" })).toThrow("Enter the amount in figures.");
    expect(() => repaymentInput.parse({ ...base, amount: "" })).toThrow("Enter the amount in figures.");
    expect(() => repaymentInput.parse({ ...base, amount: "0" })).toThrow("more than zero");
  });
  it("checks the dates even while other answers are missing", () => {
    const r = transactionInput.safeParse({ startsOn: "2027-02-01", endsOn: "2027-01-01", milestones: [] });
    expect(r.error!.issues.map((i) => i.message)).toContain("The end date is before the start date.");
  });
  it("keeps every milestone inside the agreement, and says which one is not", () => {
    const wrong = (dates: string[], startsOn = "2026-12-24", endsOn = "2026-12-26") =>
      transactionInput
        .safeParse({ startsOn, endsOn, milestones: dates.map((dueOn) => ({ title: "Goods sold", dueOn })) })
        .error!.issues.filter((i) => i.path[0] === "milestones")
        .map((i) => `${i.path.join(".")}: ${i.message}`);
    expect(wrong(["2026-12-05", "2026-12-25", "2026-12-31"])).toEqual([
      "milestones.0.dueOn: This is before the agreement starts, on 24 Dec 2026.",
      "milestones.2.dueOn: This is after the agreement ends, on 26 Dec 2026.",
    ]);
    expect(wrong(["2026-12-24", "2026-12-26"])).toEqual([]);
    // One problem at a time: dates in the wrong order are reported on their own.
    expect(wrong(["2026-12-25"], "2027-02-01", "2027-01-01")).toEqual([]);
    expect(wrong([""])).toEqual(["milestones.0.dueOn: Choose a date."]);
  });
  it("refuses a day that does not exist", () => {
    const r = transactionInput.safeParse({ startsOn: "2026-02-31", endsOn: "2026-03-10", milestones: [] });
    expect(r.error!.issues.find((i) => i.path[0] === "startsOn")!.message).toBe("Choose the start date.");
  });
  it("says how far away a date is", () => {
    expect(inDays("2026-12-31", "2026-12-24")).toBe("in 7 days");
    expect(inDays("2026-12-21", "2026-12-24")).toBe("3 days ago");
    expect(inDays("2026-12-25", "2026-12-24")).toBe("tomorrow");
    expect(inDays("2027-04-30", "2026-12-24")).toBe("in 4 months");
  });
});
