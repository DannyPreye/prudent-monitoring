import { expect, test } from "@playwright/test";
import { as, mailCount, fits, mailed, signIn } from "./helpers";

test("sign up, confirm, set up, get checked, sign out, forget, reset, sign in", async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const email = `bola-${Date.now()}@farm.example`, first = "copper lantern river", second = "window basket orange", farm = `Bola Farms ${Date.now()}`;
  await page.goto("/"); await expect(page).toHaveURL(/login/); await page.getByRole("link", { name: "Create an account" }).click(); await page.waitForURL(/signup/);
  await page.getByLabel("Your name").fill("Bola Ade"); await page.getByLabel("Work email").fill(email); await page.getByLabel("Password", { exact: true }).fill("short"); await page.getByRole("button", { name: "Create account" }).click(); await expect(page.getByText(/Use at least 12/).first()).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(first); await page.getByLabel("Confirm password", { exact: true }).fill("copper lantern rivet"); await page.getByRole("button", { name: "Create account" }).click(); await expect(page.getByText("The two passwords do not match.").first()).toBeVisible();
  const pass = page.getByLabel("Password", { exact: true }), confirm = page.getByLabel("Confirm password", { exact: true });
  for (const [typed, says] of [["short", "Too short."], ["password1234", "Too easy to guess."], ["Bola Ade 2026!", "Too easy to guess."], ["copper lantern river", "Strong."]]) { await pass.fill(typed); await expect(page.getByText(says)).toBeVisible(); }
  await page.getByRole("button", { name: "Show password", exact: true }).click(); await expect(pass).toHaveAttribute("type", "text"); await expect(pass).toHaveValue(first); await expect(confirm).toHaveAttribute("type", "password"); await fits(page);
  await page.getByRole("button", { name: "Hide password", exact: true }).click(); await expect(pass).toHaveAttribute("type", "password"); await page.getByRole("button", { name: "Show confirm password" }).click(); await expect(confirm).toHaveAttribute("type", "text");
  await confirm.fill(first); await page.getByRole("button", { name: "Create account" }).click(); await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible(); await fits(page);
  for (const p of ["/", "/market", "/account", "/transactions", "/people"]) { await page.goto(p); await expect(page).toHaveURL(/welcome/); }

  const other = await (await browser.newContext()).newPage(), verify = (await mailed(email, "Confirm your email")).url!;
  await other.goto(verify); await other.getByRole("button", { name: "Yes, confirm it" }).click(); await expect(other).toHaveURL(/login/); await other.goto(verify); await expect(other.getByText("This link no longer works")).toBeVisible();

  await page.goto("/welcome"); await fits(page); await page.getByRole("button", { name: "Continue" }).click(); await expect(page.getByText("Choose the one that fits you.").first()).toBeVisible();
  await page.getByLabel(/I finance trade/).check(); await page.getByRole("button", { name: "Continue" }).click(); await expect(page.getByLabel("What you finance")).toBeVisible();
  await page.getByRole("link", { name: "Change this" }).click(); await page.getByLabel(/My business receives finance/).check(); await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("What you trade")).toBeVisible(); await fits(page); await page.reload(); await expect(page.getByLabel("What you trade")).toBeVisible();
  await page.getByLabel("Business name").fill(farm); await page.getByLabel("What you trade").fill("Sesame"); await page.getByLabel("Town or city").fill("Kano"); await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "One picture to know" })).toBeVisible(); await fits(page); await page.goto("/"); await expect(page).toHaveURL(/welcome/);
  await page.getByRole("button", { name: "Go to my dashboard" }).click(); await expect(page.getByRole("heading", { name: "You are signed up" })).toBeVisible(); await fits(page); await page.goto("/welcome"); await expect(page).toHaveURL(/\/$/); await page.goto("/people"); await expect(page).toHaveURL(/\/$/);

  await as(other, "Prudent"); await expect(other.getByText(farm)).toBeVisible(); await other.goto("/transactions/new"); await expect(other.getByLabel(/^Investee/).locator("option", { hasText: farm })).toHaveCount(0);
  const card = other.locator("#new .rows > div").filter({ hasText: farm });
  await other.goto("/profiles"); await expect(card.getByText("Their email address is confirmed.")).toBeVisible(); await card.getByRole("button", { name: "Confirm this business" }).click(); await expect(card).toHaveCount(0);
  await other.goto("/transactions/new"); await expect(other.getByLabel(/^Investee/).locator("option", { hasText: farm })).toHaveCount(1); await page.goto("/"); await expect(page.getByRole("heading", { name: "You are ready to go" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click(); await expect(page).toHaveURL(/login/); await page.goto("/"); await expect(page).toHaveURL(/login/);
  await page.getByRole("link", { name: "Forgot your password?" }).click(); await page.waitForURL(/forgot/); await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible(); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Send me a link" }).click(); await expect(page.getByText("a link is on its way")).toBeVisible();
  await page.goto((await mailed(email, "Choose a new password")).url!); await page.getByLabel("Password", { exact: true }).fill(second); await page.getByLabel("Confirm password", { exact: true }).fill(second); await page.getByRole("button", { name: "Save new password" }).click(); await expect(page.getByRole("heading", { name: "You are ready to go" })).toBeVisible(); await mailed(email, "Your password was changed");
  await page.getByRole("button", { name: "Sign out" }).click(); await expect(page).toHaveURL(/login/); await signIn(page, email, first); await expect(page.getByText("do not match an account")).toBeVisible(); await signIn(page, email, second); await page.waitForURL("/");
});

test("forgot password gives the same answer for everyone", async ({ page }) => {
  for (const email of [`nobody-${Date.now()}@example.com`, "desk@prudent.example"]) { await page.goto("/forgot"); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Send me a link" }).click(); await expect(page.getByText(`If ${email} has an account, a link is on its way.`)).toBeVisible(); await page.waitForTimeout(500); expect(mailCount(email, "Choose a new password")).toBe(0); }
});
