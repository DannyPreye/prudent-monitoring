import { describe, expect, it } from "vitest";
import { strength } from "@/lib/password";
import { passwordRule } from "@/server/people";

describe("password strength", () => {
  it("rates from refused to strong", () => {
    for (const p of [
      "",
      "short",
      "elevenchars",
      "password1234",
      "Password1234!",
      "qwertyuiop12",
      "123456789012",
      "abcdefghijkl",
      "aaaaaaaaaaaaaa",
    ])
      expect(strength(p).level, p).toBe(0);
    expect(strength("mangotable99").level).toBe(1);
    expect(strength("copper lantern river").level).toBe(3);
  });
  it("counts down the characters still needed", () => {
    expect(strength("elevenchars").tip).toBe("1 more character needed.");
    expect(strength("ten chars!").tip).toBe("2 more characters needed.");
  });
  it("does not count your own name or email", () => {
    expect(strength("bolaade2026x").level).toBeGreaterThan(0);
    expect(strength("bolaade2026x", ["bolaade"]).level).toBe(0);
  });
  it("never disagrees with the server", () => {
    for (const p of ["short", "password1234", "mangotable99", "copper lantern river", "aaaaaaaaaaaaaa"])
      expect(passwordRule.safeParse(p).success, p).toBe(strength(p).level > 0);
  });
});
