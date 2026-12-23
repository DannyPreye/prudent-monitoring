import { describe, expect, it } from "vitest";
import { isStale, margin, position, procurementRisk, toPerTonne } from "@/lib/calc";
import { naira } from "@/lib/format";
import { parseMansa, parseMetalCharts, parseNinjas, parseYahoo } from "@/market/feeds";

describe("figures", () => {
  it("works out exposure", () => expect(position(100, 20)).toMatchObject({ outstanding: 80, repaidPct: 20 }));
  it("flags a 20% shortfall against a 10% limit", () => expect(procurementRisk(100, 80, 10)).toEqual({ pct: 20, severity: "high" }));
  it("does not flag a shortfall exactly at the limit, or a surplus", () => { expect(procurementRisk(100, 90, 10)).toBeNull(); expect(procurementRisk(100, 120, 10)).toBeNull(); });
  it("works out margin", () => expect(margin(1_000_000, 1_250_000)).toEqual({ perTonne: 250_000, pct: 20 }));
  it("converts units to tonnes", () => { expect(toPerTonne(1400, "kg", "sesame")).toBe(1_400_000); expect(toPerTonne(12.84, "bushel", "soybeans")).toBeCloseTo(471.79, 1); expect(() => toPerTonne(1, "bushel", "sesame")).toThrow(); expect(() => toPerTonne(1, "barrel", "sesame")).toThrow(); });
  it("knows when a price is old", () => { const now = new Date("2026-12-23"); expect(isStale(new Date("2026-12-22"), now, 4)).toBe(false); expect(isStale(new Date("2026-12-01"), now, 4)).toBe(true); });
  it("writes naira the short way", () => { expect(naira(13_000_000_000)).toBe("₦130m"); expect(naira(125_000_000_000)).toBe("₦1.25bn"); });
});
describe("price feeds", () => {
  it("reads Yahoo and skips empty days", () => { const q = parseYahoo({ chart: { result: [{ meta: { currency: "USX" }, timestamp: [1798000000, 1798086400], indicators: { quote: [{ close: [1284, null] }] } }] } }); expect(q).toHaveLength(1); expect(q[0].asOf.toISOString()).toMatch(/T00:00:00/); });
  it("reads Mansa and dates a monthly average to the month end", () => expect(parseMansa({ data: [{ symbol: "SOYBEAN", price: 445.17, unit: "USD per metric ton", as_of: "2026-11" }, { symbol: "GOLD", price: 1, unit: "USD per troy oz", as_of: "2026-11" }] })).toMatchObject([{ slug: "soybeans", currency: "USD", unit: "metric ton", asOf: new Date("2026-11-30") }]));
  it("reads API Ninjas", () => expect(parseNinjas({ price: 1280, updated: 1798000000, currency_unit: "USX", unit: "bushel" })[0]).toMatchObject({ price: 1280, currency: "USX" }));
  it("finds lithium and refuses a reply without it", () => { expect(parseMetalCharts({ data: [{ symbol: "XAU", price: 1 }, { symbol: "LC", price: 13908, unit: "mt", timestamp: "2026-12-23T00:00:00Z" }] })[0].price).toBe(13908); expect(() => parseMetalCharts({ data: [] })).toThrow(); });
});
