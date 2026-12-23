import { expect, test, type Page } from "@playwright/test";
import { as as demo, signIn } from "./helpers";

const setPassword = async (page: Page, password: string, button: string) => { await page.getByLabel("Password", { exact: true }).fill(password); await page.getByLabel("Confirm password", { exact: true }).fill(password); await page.getByRole("button", { name: button }).click(); };

test("an account from invitation to switched off", async ({ page: admin, browser }) => {
  const first = "copper lantern river", second = "window basket orange", third = "marble falcon seven", email = "ada@investor-a.example";
  await demo(admin, "Prudent"); await admin.getByRole("link", { name: "People" }).click();
  await admin.getByLabel("Name").fill("Ada Obi"); await admin.getByLabel("Email").fill(email); await admin.getByLabel(/^Joins/).selectOption({ label: "Investor A" });
  await admin.getByRole("button", { name: "Make the invitation" }).click(); const link = await admin.getByLabel("One-time link").inputValue();

  const phone = await (await browser.newContext()).newPage(), laptop = await (await browser.newContext()).newPage();
  await phone.goto(link); await expect(phone.getByText("You are joining Investor A")).toBeVisible();
  await setPassword(phone, "short", "Create my account"); await expect(phone.getByText(/Use at least 12/).first()).toBeVisible();
  await setPassword(phone, first, "Create my account"); await expect(phone.getByRole("heading", { level: 1 })).toContainText("₦130m");
  await phone.goto("/people"); await expect(phone).toHaveURL(/\/$/);
  await laptop.goto(link); await expect(laptop.getByText("This link no longer works")).toBeVisible();

  await signIn(laptop, email, first); await laptop.waitForURL("/"); await laptop.getByRole("link", { name: "Ada Obi" }).click();
  await laptop.getByLabel("Current password", { exact: true }).fill("not the password"); await laptop.getByLabel("New password", { exact: true }).fill(second); await laptop.getByLabel("Confirm new password", { exact: true }).fill(second); await laptop.getByRole("button", { name: "Change password" }).click(); await expect(laptop.getByText("Your current password is not right.")).toBeVisible();
  await laptop.getByLabel("Current password", { exact: true }).fill(first); await laptop.getByLabel("New password", { exact: true }).fill(second); await laptop.getByLabel("Confirm new password", { exact: true }).fill(second); await laptop.getByRole("button", { name: "Change password" }).click(); await expect(laptop.getByText("Password changed.")).toBeVisible();
  await phone.goto("/"); await expect(phone).toHaveURL(/login/); await laptop.goto("/"); await expect(laptop).toHaveURL(/\/$/);

  await signIn(phone, email, second); await phone.waitForURL("/"); await laptop.goto("/account"); await expect(laptop.getByText(/^Signed in/)).toHaveCount(1); await laptop.getByRole("button", { name: "Sign out everywhere else" }).click(); await expect(laptop.getByText(/^Signed in/)).toHaveCount(0);
  await phone.goto("/"); await expect(phone).toHaveURL(/login/);

  const ada = admin.locator(".rows > div").filter({ hasText: email });
  await admin.goto("/people"); await ada.getByRole("button", { name: "New password link" }).click(); const reset = await ada.getByLabel("One-time link").inputValue();
  await phone.goto(reset); await setPassword(phone, third, "Save new password"); await phone.waitForURL("/"); await laptop.goto("/"); await expect(laptop).toHaveURL(/login/);

  await ada.getByRole("button", { name: "Switch off" }).click(); await expect(ada.getByText("Switched off", { exact: true })).toBeVisible(); await phone.goto("/"); await expect(phone).toHaveURL(/login/);
  await signIn(phone, email, third); await expect(phone.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible(); await expect(phone).toHaveURL(/login/);
});

test("guessing is stopped, even with the right password afterwards", async ({ page }) => {
  for (let i = 0; i < 5; i++) { await signIn(page, "office@horizon.example", `wrong-guess-${i}`); await expect(page.getByText("do not match an account")).toBeVisible(); }
  await signIn(page, "office@horizon.example", process.env.DEMO_PASSWORD!); await expect(page.getByText("Too many attempts")).toBeVisible(); await expect(page).toHaveURL(/login/);
});

test("shared demo accounts cannot be locked, and hide other reviewers", async ({ page, browser }) => {
  await demo(await (await browser.newContext()).newPage(), "Investor A"); await demo(page, "Investor A"); await page.goto("/account"); await expect(page.getByText("its password cannot be changed")).toBeVisible(); await expect(page.getByLabel("Current password", { exact: true })).toHaveCount(0);
  await expect(page.getByText("This device")).toBeVisible(); await expect(page.getByText(/^Signed in/)).toHaveCount(0);
});
