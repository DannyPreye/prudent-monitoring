/** Fictional accounts for reviewers. The shared password lives in DEMO_PASSWORD. */
export const demoAccounts = [
  { email: "desk@prudent.example", name: "Tola Adeyemi", role: "prudent", org: null },
  { email: "team@investor-a.example", name: "Investor A", role: "investor", org: "Investor A" },
  { email: "team@investor-b.example", name: "Investor B", role: "investor", org: "Investor B" },
  { email: "office@alpha.example", name: "Alpha Commodities", role: "investee", org: "Alpha Commodities" },
  { email: "office@horizon.example", name: "Horizon Trading", role: "investee", org: "Horizon Trading" },
  { email: "office@meridian.example", name: "Meridian Minerals", role: "investee", org: "Meridian Minerals" },
] as const;
/** Reviewers share these accounts, so nobody may lock the others out. Set LOCK_DEMO_ACCOUNTS=0 to retire them. */
export const isLockedDemo = (email: string) => process.env.LOCK_DEMO_ACCOUNTS !== "0" && demoAccounts.some((a) => a.email === email);
