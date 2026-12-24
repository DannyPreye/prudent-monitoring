import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mails } from "@/emails";
import { color } from "@/emails/frame";
import { samples } from "@/emails/samples";
import { insidePath } from "@/lib/paths";
import { written } from "@/server/mail";

describe.each(Object.entries(samples()))("the %s email", (_, mail) => {
  it("reads well with pictures blocked, in plain text, and in Gmail", async () => {
    const { html, text } = await written(mail);
    expect(html).not.toMatch(/<(img|script|svg|link)\b/);
    expect(html.match(/<h1/g)).toHaveLength(1);
    // Gmail cuts off anything over 102 KB.
    expect(Buffer.byteLength(html)).toBeLessThan(60_000);
    expect(text).not.toMatch(/<\/?[a-z]|undefined|null|NaN|\[object/);
    expect(text).toMatch(/You got this because|We send this|If you did not ask/);
    if (mail.url) {
      expect(html).toContain(`href="${mail.url}"`);
      expect(text).toContain(mail.url);
    }
  });
});

it("has a sample of every email", () => {
  const shown = new Set(Object.values(samples()).map((m) => m.kind));
  expect(shown.size).toBe(Object.keys(mails).length);
});

it("uses the same colours as the app", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  for (const [name, value] of Object.entries(color)) expect(css, name).toContain(`--color-${name}: ${value};`);
});

it("names cannot put code into an email", async () => {
  const { html } = await written(
    mails.verify("x@farm-mail.ng", '<img src=x onerror="a">', "https://prudent.example/verify/a"),
  );
  expect(html).not.toContain("<img");
  expect(html).toContain("&lt;img");
});

it("signing in only ever leads to a page on this site", () => {
  for (const to of ["/", "/transactions/1?tab=risks", "/businesses/2"]) expect(insidePath(to)).toBe(to);
  for (const to of [
    null,
    undefined,
    "",
    "//evil.example",
    "/\\evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "/a\nb",
    "businesses",
  ])
    expect(insidePath(to)).toBe("/");
});
