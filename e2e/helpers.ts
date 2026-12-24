import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { demoAccounts } from "../src/server/demo";

export const signIn = async (page: Page, email: string, password: string) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
};

/** Signs in as a sample account, with its real email and password. */
export const as = async (page: Page, who: string) => {
  const account = demoAccounts.find((x) => x.name === who || (who === "Prudent" && x.role === "prudent"))!;
  await page.context().clearCookies();
  await signIn(page, account.email, process.env.DEMO_PASSWORD!);
  await page.waitForURL("/");
};

export const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** The big heading at the top of the page. */
export const heading = (page: Page) => page.getByRole("heading", { level: 1 });
/** The side panel that is open. */
export const panel = (page: Page) => page.getByRole("dialog");
export const section = (page: Page, name: string) => page.getByRole("tab", { name });
export const main = (page: Page) => page.getByRole("main");
export const inMenu = (page: Page, name: string | RegExp) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });

/** Opens a transaction from the list, by the name of its business. */
export const openTransaction = async (page: Page, business: string) => {
  await page.goto("/transactions");
  await main(page).getByRole("link", { name: business }).first().click();
  await expect(section(page, "Overview")).toBeVisible();
};

type Mail = { to: string; subject: string; url?: string };
const inbox = (to: string, subject: string): Mail[] => {
  try {
    const lines = readFileSync(`.data-e2e/${process.env.E2E_PORT ?? "3211"}.jsonl`, "utf8")
      .trim()
      .split("\n");
    return lines.map((l) => JSON.parse(l) as Mail).filter((m) => m.to === to && m.subject === subject);
  } catch {
    return [];
  }
};
export const mailCount = (to: string, subject: string) => inbox(to, subject).length;
export const mailed = async (to: string, subject: string) => {
  await expect.poll(() => mailCount(to, subject)).toBeGreaterThan(0);
  return inbox(to, subject)[0];
};

/** A 12-megapixel photo with camera-like grain, which makes it heavier than one save can carry. */
export const phonePhoto = async (page: Page) =>
  Buffer.from(
    await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 4032, height: 3024 }),
        pen = canvas.getContext("2d")!,
        shot = pen.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < shot.data.length; i += 4) {
        const light = 90 + 70 * Math.sin(i / 90_000) + Math.random() * 46;
        shot.data.set([light + 25, light, light - 35, 255], i);
      }
      pen.putImageData(shot, 0, 0);
      return canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
    }),
    "base64",
  );

/** Nothing on the page is wider than the screen. */
export const fits = async (page: Page) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, `${page.url()} scrolls sideways`).toBeLessThanOrEqual(0);
};
