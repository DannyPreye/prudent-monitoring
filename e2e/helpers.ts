import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { demoAccounts } from "../src/server/demo";

export const signIn = async (page: Page, email: string, password: string) => { await page.goto("/login"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password", { exact: true }).fill(password); await page.getByRole("button", { name: "Sign in", exact: true }).click(); };
/** Signs in as a sample account, with its real email and password. */
export const as = async (page: Page, who: string) => {
  const a = demoAccounts.find((x) => x.name === who || (who === "Prudent" && x.role === "prudent"))!;
  await page.context().clearCookies(); await signIn(page, a.email, process.env.DEMO_PASSWORD!); await page.waitForURL("/");
};
const inbox = (to: string, subject: string): { url?: string }[] => { try { return readFileSync(`.data-e2e/${process.env.E2E_PORT ?? "3211"}.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((m) => m.to === to && m.subject === subject); } catch { return []; } };
export const mailed = async (to: string, subject: string, nth = 1) => { await expect.poll(() => inbox(to, subject).length).toBeGreaterThanOrEqual(nth); return inbox(to, subject)[nth - 1]; };
export const mailCount = (to: string, subject: string) => inbox(to, subject).length;
export const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
