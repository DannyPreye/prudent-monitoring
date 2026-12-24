import { expect, test } from "@playwright/test";
import { fits, heading, mailCount, mailed, main, panel, signIn } from "./helpers";

const PRUDENT = "desk@prudent.example";

test("sign up, confirm, set up, get checked, sign out, forget, reset, sign in", async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const stamp = Date.now(),
    email = `bola-${stamp}@farm.example`,
    farm = `Bola Farms ${stamp}`;
  const first = "copper lantern river",
    second = "window basket orange";
  const pass = page.getByLabel("Password", { exact: true }),
    confirm = page.getByLabel("Confirm password", { exact: true });

  await test.step("sign up, with the password rules explained on the way", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/login/);
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.waitForURL(/signup/);
    await page.getByLabel("Your name").fill("Bola Ade");
    await page.getByLabel("Work email").fill(email);
    await pass.fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/Use at least 12/).first()).toBeVisible();
    await pass.fill(first);
    await expect(page.getByText(/Use at least 12/)).toHaveCount(0);
    await confirm.fill("copper lantern rivet");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("The two passwords do not match.").first()).toBeVisible();
    for (const [typed, says] of [
      ["short", "Too short."],
      ["password1234", "Too easy to guess."],
      ["Bola Ade 2026!", "Too easy to guess."],
      [first, "Strong."],
    ]) {
      await pass.fill(typed);
      await expect(page.getByText(says)).toBeVisible();
    }
    await page.getByRole("button", { name: "Show password", exact: true }).click();
    await expect(pass).toHaveAttribute("type", "text");
    await expect(pass).toHaveValue(first);
    await expect(confirm).toHaveAttribute("type", "password");
    await fits(page);
    await page.getByRole("button", { name: "Hide password", exact: true }).click();
    await expect(pass).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show confirm password" }).click();
    await expect(confirm).toHaveAttribute("type", "text");
    await confirm.fill(first);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await fits(page);
  });

  await test.step("nothing opens before setting up is finished", async () => {
    for (const path of ["/", "/market", "/account", "/transactions", "/team"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/welcome/);
    }
  });

  const other = await (await browser.newContext()).newPage();
  await test.step("confirm the email from another device, once", async () => {
    const verify = (await mailed(email, "Confirm your email")).url!;
    await other.goto(verify);
    await other.getByRole("button", { name: "Yes, confirm it" }).click();
    await expect(other).toHaveURL(/login/);
    await expect(other.getByText("Your email is confirmed.")).toBeVisible();
    await other.goto(verify);
    await expect(other.getByText("This link no longer works")).toBeVisible();
  });

  await test.step("choose a side, change it, and describe the business", async () => {
    await page.goto("/welcome");
    await fits(page);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Choose the one that fits you.").first()).toBeVisible();
    await page.getByLabel(/I finance trade/).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel("What you finance")).toBeVisible();
    await page.getByRole("link", { name: "Change this" }).click();
    await page.getByLabel(/My business receives finance/).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel("What you trade")).toBeVisible();
    await fits(page);
    await page.reload();
    await expect(page.getByLabel("What you trade")).toBeVisible();
    await page.getByLabel("Business name").fill(farm);
    await page.getByLabel("What you trade").fill("Sesame");
    await page.getByLabel("Town or city").fill("Kano");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "One picture to know" })).toBeVisible();
    await fits(page);
    await page.goto("/");
    await expect(page).toHaveURL(/welcome/);
    await page.getByRole("button", { name: "Go to my dashboard" }).click();
    await expect(heading(page)).toHaveText("You are signed up");
    await fits(page);
    await expect(main(page).getByText(`You will get an email at ${email} when it is done.`)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Testing this app?" })).toBeVisible();
    for (const path of ["/team", "/businesses"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
    }
    await page.getByRole("link", { name: "See prices" }).click();
    await expect(page.getByRole("heading", { name: "Soybeans" })).toBeVisible();
  });

  await test.step("someone signed in is sent to their portal by every page about signing in", async () => {
    const used = (await mailed(email, "Confirm your email")).url!;
    for (const path of ["/login", "/signup", "/forgot", "/welcome", used, "/join/not-a-real-link"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/:\d+\/$/);
      await expect(heading(page)).toHaveText("You are signed up");
    }
  });

  await test.step("Prudent is emailed, signs in, lands on the check and does it", async () => {
    const waiting = await mailed(PRUDENT, `${farm} is waiting for your check`);
    await other.goto(waiting.url!);
    await expect(other).toHaveURL(/login/);
    await other.getByLabel("Email").fill(PRUDENT);
    await other.getByLabel("Password", { exact: true }).fill(process.env.DEMO_PASSWORD!);
    await other.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(heading(other)).toHaveText(farm);
    const check = other.url(),
      choices = other.getByLabel("Investee", { exact: true }).locator("option", { hasText: farm });

    await other.goto("/transactions/new");
    await expect(choices).toHaveCount(0);
    await other.goto("/");
    await main(other)
      .getByRole("listitem")
      .filter({ hasText: farm })
      .getByRole("link", { name: "Check the business" })
      .click();
    await other.waitForURL(check);
    await expect(other.getByText("The email address works")).toBeVisible();
    await expect(other.getByRole("link", { name: "Open the CAC register" })).toHaveAttribute("href", /cac\.gov\.ng/);
    await other.setViewportSize({ width: 360, height: 780 });
    await fits(other);
    await other.setViewportSize({ width: 1280, height: 800 });
    await other.getByRole("button", { name: "Decline" }).click();
    await expect(panel(other).getByText("cannot be undone")).toBeVisible();
    await panel(other).getByRole("button", { name: "Close" }).click();
    await other.getByRole("button", { name: "Confirm this business" }).click();
    await expect(other.getByText("Say how you checked, in a few words.")).toBeVisible();
    await other.getByLabel("How did you check?").fill("Called the number in the register");
    await other.getByRole("button", { name: "Confirm this business" }).click();
    await expect(other.getByText(`${farm} is confirmed.`)).toBeVisible();
    await expect(main(other).getByText("Called the number in the register")).toBeVisible();
    await main(other).getByRole("link", { name: "Open a transaction" }).click();
    await expect(other.getByLabel("Investee", { exact: true }).locator("option:checked")).toHaveText(farm);
  });

  await test.step("the person who was waiting sees it when they come back to the page", async () => {
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(heading(page)).toHaveText("You are ready to go");
    await page.goto((await mailed(email, `${farm} is confirmed`)).url!);
    await expect(heading(page)).toHaveText("You are ready to go");
  });

  await test.step("sign out, forget the password, choose a new one", async () => {
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out", exact: true }).locator("visible=true").click();
    await expect(page).toHaveURL(/login/);
    await page.goto("/");
    await expect(page).toHaveURL(/login/);
    await page.getByRole("link", { name: "Forgot your password?" }).click();
    await page.waitForURL(/forgot/);
    await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send me a link" }).click();
    await expect(page.getByText("a link is on its way")).toBeVisible();
    await page.goto((await mailed(email, "Choose a new password")).url!);
    await pass.fill(second);
    await confirm.fill(second);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(heading(page)).toHaveText("You are ready to go");
    await mailed(email, "Your password was changed");
    await page.context().clearCookies();
    await signIn(page, email, first);
    await expect(page.getByText("do not match an account")).toBeVisible();
    await signIn(page, email, second);
    await page.waitForURL("/");
  });
});

test("forgot password gives the same answer for everyone", async ({ page }) => {
  for (const email of [`nobody-${Date.now()}@example.com`, "desk@prudent.example"]) {
    await page.goto("/forgot");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send me a link" }).click();
    await expect(page.getByText(`If ${email} has an account, a link is on its way.`)).toBeVisible();
    await page.waitForTimeout(500);
    expect(mailCount(email, "Choose a new password")).toBe(0);
  }
});
