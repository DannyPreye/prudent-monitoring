import { z } from "zod";

export type Quote = {
  slug: string;
  source: string;
  sourceUrl: string;
  price: number;
  currency: string;
  unit: string;
  asOf: Date;
};
export type Feed = { source: string; needs?: string; fetch: () => Promise<Quote[]> };

const get = async (url: string, headers: Record<string, string> = {}, triesLeft = 1): Promise<unknown> => {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (compatible; price-check)", ...headers },
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch (e) {
    if (triesLeft) return get(url, headers, triesLeft - 1);
    throw e;
  }
  if (!res.ok) throw new Error(`Answered with status ${res.status}`);
  return res.json();
};
const num = z.coerce.number().positive().finite();

export const parseYahoo = (raw: unknown): Quote[] => {
  const r = z
    .object({
      chart: z.object({
        result: z
          .array(
            z.object({
              meta: z.object({ currency: z.string() }),
              timestamp: z.array(z.number()),
              indicators: z.object({ quote: z.array(z.object({ close: z.array(z.number().nullable()) })) }),
            }),
          )
          .min(1),
      }),
    })
    .parse(raw).chart.result[0];
  // One point per day, keyed to the day, so re-fetching never piles up duplicates.
  return r.timestamp.flatMap((t, i) => {
    const close = r.indicators.quote[0].close[i];
    return close
      ? [
          {
            slug: "soybeans",
            source: "CBOT futures via Yahoo Finance",
            sourceUrl: "https://finance.yahoo.com/quote/ZS=F",
            price: close,
            currency: r.meta.currency,
            unit: "bushel",
            asOf: new Date(new Date(t * 1000).toISOString().slice(0, 10)),
          },
        ]
      : [];
  });
};
export const parseNinjas = (raw: unknown): Quote[] => {
  const r = z
    .object({
      price: num,
      updated: z.number(),
      currency_unit: z.string().default("USX"),
      unit: z.string().default("bushel"),
    })
    .parse(raw);
  return [
    {
      slug: "soybeans",
      source: "CME futures via API Ninjas",
      sourceUrl: "https://api-ninjas.com/api/commodityprice",
      price: r.price,
      currency: r.currency_unit,
      unit: r.unit,
      asOf: new Date(r.updated * 1000),
    },
  ];
};
export const parseMansa = (raw: unknown): Quote[] => {
  const r = z
    .object({
      data: z.array(z.object({ symbol: z.string(), price: z.unknown(), unit: z.string(), as_of: z.string() })),
    })
    .parse(raw);
  const map: Record<string, string> = { SOYBEAN: "soybeans", SESAME: "sesame", LITHIUM: "lithium" };
  return r.data
    .filter((d) => map[d.symbol])
    .map((d) => {
      const [currency] = d.unit.split(" ");
      // "2026-11" is a monthly average, so it is as fresh as the end of that month.
      const asOf = /^\d{4}-\d{2}$/.test(d.as_of)
        ? new Date(Date.UTC(+d.as_of.slice(0, 4), +d.as_of.slice(5), 0))
        : new Date(d.as_of);
      return {
        slug: map[d.symbol],
        source: "Monthly average via Mansa Markets",
        sourceUrl: "https://www.mansamarkets.com/commodities",
        price: num.parse(d.price),
        currency,
        unit: d.unit.replace(/^\w+ (per )?/, ""),
        asOf,
      };
    });
};
export const parseMetalCharts = (raw: unknown): Quote[] => {
  // The free plan returns every metal in one call; find lithium wherever it sits.
  const hit = (function find(o: unknown): Record<string, unknown> | null {
    if (Array.isArray(o)) {
      for (const x of o) {
        const f = find(x);
        if (f) return f;
      }
      return null;
    }
    if (o && typeof o === "object") {
      const r = o as Record<string, unknown>;
      if (r.symbol === "LC" && r.price != null) return r;
      for (const x of Object.values(r)) {
        const f = find(x);
        if (f) return f;
      }
    }
    return null;
  })(raw);
  const r = z
    .object({ price: num, currency: z.string().default("USD"), unit: z.string(), timestamp: z.string() })
    .parse(hit ?? {});
  return [
    {
      slug: "lithium",
      source: "GFEX lithium carbonate via MetalCharts",
      sourceUrl: "https://metalcharts.org/lithium-price",
      price: r.price,
      currency: r.currency,
      unit: r.unit,
      asOf: new Date(r.timestamp),
    },
  ];
};
export const parseFx = (raw: unknown) => {
  const r = z.object({ rates: z.object({ NGN: num }), time_last_update_unix: z.number() }).parse(raw);
  return { rate: r.rates.NGN, asOf: new Date(r.time_last_update_unix * 1000) };
};

export const fetchFx = async () => parseFx(await get("https://open.er-api.com/v6/latest/USD"));
export const feeds: Feed[] = [
  {
    source: "Yahoo Finance",
    fetch: async () =>
      parseYahoo(await get("https://query1.finance.yahoo.com/v8/finance/chart/ZS=F?range=3mo&interval=1d")),
  },
  {
    source: "Mansa Markets",
    needs: "MANSA_API_KEY",
    fetch: async () =>
      parseMansa(
        await get("https://mansaapi.com/api/v1/markets/commodities", {
          authorization: `Bearer ${process.env.MANSA_API_KEY}`,
        }),
      ),
  },
  {
    source: "API Ninjas",
    needs: "API_NINJAS_KEY",
    fetch: async () =>
      parseNinjas(
        await get("https://api.api-ninjas.com/v1/commodityprice?name=soybean", {
          "X-Api-Key": process.env.API_NINJAS_KEY!,
        }),
      ),
  },
  {
    source: "MetalCharts",
    needs: "METALCHARTS_API_KEY",
    fetch: async () =>
      parseMetalCharts(
        await get("https://api.metalcharts.org/v1/prices", {
          authorization: `Bearer ${process.env.METALCHARTS_API_KEY}`,
        }),
      ),
  },
];
