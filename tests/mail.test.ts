import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mails } from "@/emails";
import { mustConfirm, sendMail } from "@/server/mail";

const mail = mails.verify("bola@farm-mail.ng", "Bola", "https://prudent.example/verify/secret-token");
type Call = [string, { headers: Record<string, string>; body: string }];
/** Answers in order, then repeats the last one. */
const resend = (...answers: ([number, string?] | Error)[]) => {
  const f = vi.fn(async () => {
    const a = answers.length > 1 ? answers.shift()! : answers[0];
    if (a instanceof Error) throw a;
    return Response.json({ name: a[1], message: "Refused for bola@farm-mail.ng" }, { status: a[0] });
  });
  vi.stubGlobal("fetch", f);
  return f;
};
const logged: unknown[][] = [];
beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_FROM", "no-reply@mail.example");
  vi.stubEnv("EMAIL_OUTBOX", "");
  vi.stubEnv("VERCEL", "");
  logged.length = 0;
  for (const k of ["error", "warn"] as const) vi.spyOn(console, k).mockImplementation((...a) => void logged.push(a));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sending email", () => {
  it("tries again after a brief failure, without risking two emails", async () => {
    const f = resend([500], new Error("network"), [200]);
    expect(await sendMail(mail)).toBe("sent");
    expect(f).toHaveBeenCalledTimes(3);
    const calls = f.mock.calls as unknown as Call[];
    expect(new Set(calls.map(([, o]) => o.headers["Idempotency-Key"])).size).toBe(1);
    expect(JSON.parse(calls[0][1].body)).toMatchObject({
      from: "Prudent Monitoring <no-reply@mail.example>",
      to: ["bola@farm-mail.ng"],
      subject: "Confirm your email",
    });
    await sendMail(mail);
    expect((f.mock.calls as unknown as Call[])[3][1].headers["Idempotency-Key"]).not.toBe(
      calls[0][1].headers["Idempotency-Key"],
    );
  });
  it("gives up at once when trying again cannot help", async () => {
    for (const a of [
      [401, "validation_error"],
      [422, "validation_error"],
      [429, "daily_quota_exceeded"],
    ] as [number, string][]) {
      const f = resend(a);
      expect(await sendMail(mail)).toBe("failed");
      expect(f).toHaveBeenCalledTimes(1);
    }
  });
  it("calls someone unreachable only when Resend's test sender is refused", async () => {
    resend([403, "validation_error"]);
    expect(await sendMail(mail)).toBe("failed");
    vi.stubEnv("EMAIL_FROM", "onboarding@resend.dev");
    expect(await sendMail(mail)).toBe("unreachable");
    vi.stubEnv("EMAIL_FROM", "Prudent <onboarding@resend.dev>");
    expect(await sendMail(mail)).toBe("unreachable");
  });
  it("keeps links and addresses out of the logs", async () => {
    resend([500]);
    await sendMail(mail);
    vi.stubEnv("EMAIL_FROM", "onboarding@resend.dev");
    resend([403, "validation_error"]);
    await sendMail(mail);
    expect(logged).toHaveLength(2);
    expect(JSON.stringify(logged)).not.toMatch(/secret-token|bola@|Confirm your email/);
  });
  it("never writes to addresses that are only examples", async () => {
    const f = resend([200]);
    for (const to of ["desk@prudent.example", "a@example.com", "a@mail.example.org", "a@b.test", "a@localhost"])
      expect(await sendMail({ ...mail, to })).toBe("unreachable");
    expect(f).not.toHaveBeenCalled();
    for (const to of ["a@contest.ng", "a@example.ng", "a@myexample.com"])
      expect(await sendMail({ ...mail, to })).toBe("sent");
  });
  it("sends the designed email and a plain-text copy, both with the link", async () => {
    const f = resend([200]);
    await sendMail(mail);
    const { html, text } = JSON.parse((f.mock.calls as unknown as Call[])[0][1].body);
    expect(html).toContain('href="https://prudent.example/verify/secret-token"');
    expect(text).toContain("https://prudent.example/verify/secret-token");
    expect(text).not.toMatch(/<[a-z]/);
  });
  it("needs both the key and the sender, and says so", async () => {
    vi.stubEnv("EMAIL_FROM", "");
    const f = resend([200]);
    expect(await sendMail(mail)).toBe("failed");
    expect(f).not.toHaveBeenCalled();
    expect(JSON.stringify(logged)).toContain("EMAIL_FROM is not");
    const file = join(mkdtempSync(join(tmpdir(), "mail-")), "outbox.jsonl");
    vi.stubEnv("EMAIL_OUTBOX", file);
    expect(await sendMail(mail)).toBe("sent");
    expect(readFileSync(file, "utf8")).toContain("secret-token");
    vi.stubEnv("VERCEL", "1");
    expect(await sendMail(mail)).toBe("failed");
  });
});

it("asks people to confirm unless no email can reach them", () => {
  expect(mustConfirm({ emailVerified: false })).toBe(true);
  expect(mustConfirm({ emailVerified: true })).toBe(false);
  expect(mustConfirm({ emailVerified: false, emailRefusedAt: new Date() })).toBe(false);
  vi.stubEnv("RESEND_API_KEY", "");
  expect(mustConfirm({ emailVerified: false })).toBe(false);
});
