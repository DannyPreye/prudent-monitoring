/** Fictional accounts for reviewers. The shared password lives in DEMO_PASSWORD. */
export const demoAccounts = [
  { email: "desk@prudent.example", name: "Tola Adeyemi", role: "prudent", org: null, label: "Prudent", note: "Runs the monitoring desk" },
  { email: "team@investor-a.example", name: "Investor A", role: "investor", org: "Investor A", label: "Investor A", note: "Finances sesame and soybeans" },
  { email: "team@investor-b.example", name: "Investor B", role: "investor", org: "Investor B", label: "Investor B", note: "Finances lithium" },
  { email: "office@alpha.example", name: "Alpha Commodities", role: "investee", org: "Alpha Commodities", label: "Alpha Commodities", note: "Sesame, 20% short" },
  { email: "office@horizon.example", name: "Horizon Trading", role: "investee", org: "Horizon Trading", label: "Horizon Trading", note: "Soybeans, just started" },
  { email: "office@meridian.example", name: "Meridian Minerals", role: "investee", org: "Meridian Minerals", label: "Meridian Minerals", note: "Lithium, on track" },
] as const;
/** While the demo is open to anyone, nobody may lock the other reviewers out of a shared account. */
export const isLockedDemo = (email: string) => process.env.SHOW_DEMO_LOGINS === "1" && demoAccounts.some((a) => a.email === email);
