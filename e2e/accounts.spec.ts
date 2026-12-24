import { expect, test, type Page } from "@playwright/test";
import { as, heading, main, panel, signIn } from "./helpers";

const setPassword = async (page: Page, password: string, button: string) => {
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: button }).click();
};
const changePassword = async (page: Page, current: string, next: string) => {
  await page.getByLabel("Current password", { exact: true }).fill(current);
  await page.getByLabel("New password", { exact: true }).fill(next);
  await page.getByLabel("Confirm new password", { exact: true }).fill(next);
  await page.getByRole("button", { name: "Change password" }).click();
};

test("an account from invitation to switched off", async ({ page: admin, browser }) => {
  const first = "copper lantern river",
    second = "window basket orange",
    third = "marble falcon seven",
    email = "ada@investor-a.example";
  await as(admin, "Prudent");
  await admin.goto("/businesses");
  await main(admin).getByRole("link", { name: "Investor A" }).click();
  await admin.getByRole("button", { name: "Invite someone" }).click();
  await panel(admin).getByLabel("Name").fill("Ada Obi");
  await panel(admin).getByLabel("Email").fill(email);
  await panel(admin).getByRole("button", { name: "Make the invitation" }).click();
  const link = await panel(admin).getByLabel("One-time link").inputValue();
  await panel(admin).getByRole("button", { name: "Close" }).click();
  const ada = main(admin).getByRole("listitem").filter({ hasText: email });
  await expect(ada.getByText("Invited")).toBeVisible();
  // Opened by someone who is signed in, it never shows them a sign-in form.
  await admin.goto(link);
  await expect(heading(admin)).toContainText("You are signed in as");
  await expect(admin.getByLabel("Password", { exact: true })).toHaveCount(0);
  await admin.goBack();

  const phone = await (await browser.newContext()).newPage(),
    laptop = await (await browser.newContext()).newPage();
  await phone.goto(link);
  await expect(phone.getByText("You are joining Investor A")).toBeVisible();
  await setPassword(phone, "short", "Create my account");
  await expect(phone.getByText(/Use at least 12/).first()).toBeVisible();
  await setPassword(phone, first, "Create my account");
  await expect(heading(phone)).toContainText("₦130m");
  for (const path of ["/businesses", "/team"]) {
    await phone.goto(path);
    await expect(phone).toHaveURL(/\/$/);
  }
  await laptop.goto(link);
  await expect(laptop.getByText("This link no longer works")).toBeVisible();

  await signIn(laptop, email, first);
  await laptop.waitForURL("/");
  await laptop.getByRole("link", { name: "Ada Obi" }).click();
  await changePassword(laptop, "not the password", second);
  await expect(laptop.getByText("Your current password is not right.").first()).toBeVisible();
  await changePassword(laptop, first, second);
  await expect(laptop.getByText("Password changed.")).toBeVisible();
  await phone.goto("/");
  await expect(phone).toHaveURL(/login/);
  await laptop.goto("/");
  await expect(laptop).toHaveURL(/\/$/);

  await signIn(phone, email, second);
  await phone.waitForURL("/");
  await laptop.goto("/account");
  await expect(laptop.getByText(/^Signed in \d/)).toHaveCount(2);
  await laptop.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(laptop.getByText(/^Signed in \d/)).toHaveCount(1);
  await phone.goto("/");
  await expect(phone).toHaveURL(/login/);

  await admin.reload();
  await ada.getByRole("button", { name: "New password link" }).click();
  await panel(admin).getByRole("button", { name: "Make the link" }).click();
  const reset = await panel(admin).getByLabel("One-time link").inputValue();
  await panel(admin).getByRole("button", { name: "Close" }).click();
  await laptop.goto(reset);
  await laptop.getByRole("button", { name: "Sign out and continue" }).click();
  await expect(heading(laptop)).toHaveText("Choose a new password");
  await phone.goto(reset);
  await setPassword(phone, third, "Save new password");
  await phone.waitForURL("/");
  await laptop.goto("/");
  await expect(laptop).toHaveURL(/login/);

  await ada.getByRole("button", { name: "Switch off" }).click();
  await panel(admin).getByRole("button", { name: "Yes, switch it off" }).click();
  await expect(ada.getByText("Switched off", { exact: true })).toBeVisible();
  await phone.goto("/");
  await expect(phone).toHaveURL(/login/);
  await signIn(phone, email, third);
  await expect(phone.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible();
  await expect(phone).toHaveURL(/login/);
  await ada.getByRole("button", { name: "Switch on" }).click();
  await expect(ada.getByText("Switched off", { exact: true })).toHaveCount(0);
  await signIn(phone, email, third);
  await phone.waitForURL("/");
});

test("guessing is stopped, even with the right password afterwards", async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    await signIn(page, "office@horizon.example", `wrong-guess-${i}`);
    await expect(page.getByText("do not match an account")).toBeVisible();
  }
  await signIn(page, "office@horizon.example", process.env.DEMO_PASSWORD!);
  await expect(page.getByText("Too many attempts")).toBeVisible();
  await expect(page).toHaveURL(/login/);
});

test("shared demo accounts cannot be locked, and hide other reviewers", async ({ page, browser }) => {
  await as(await (await browser.newContext()).newPage(), "Investor A");
  await as(page, "Investor A");
  await page.goto("/account");
  await expect(page.getByText("its password cannot be changed")).toBeVisible();
  await expect(page.getByLabel("Current password", { exact: true })).toHaveCount(0);
  await expect(page.getByText("This device")).toBeVisible();
  await expect(page.getByText(/^Signed in \d/)).toHaveCount(1);
});

test("a sign-in page left open in another tab catches up", async ({ page, context }) => {
  // A test browser has no tabs to switch between, so this says "the tab is being looked at again".
  const lookAgain = () => old.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const old = await context.newPage();
  await old.goto("/login");
  await old.getByLabel("Email").fill("half@typed");
  await Promise.all([old.waitForResponse((r) => r.url().includes("/login") && r.ok()), lookAgain()]);
  await expect(old.getByLabel("Email")).toHaveValue("half@typed");
  await as(page, "Investor A");
  await lookAgain();
  await expect(old).toHaveURL(/:\d+\/$/);
  await expect(heading(old)).toContainText("₦130m");
});
