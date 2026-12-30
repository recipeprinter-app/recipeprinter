import { describe, expect, it } from "vitest";
import { emailNeedsConfirming, hasPassword, MIN_PASSWORD_LENGTH, newPasswordProblem } from "@/lib/accountPassword";

const account = (providers: string[], emailVerified = true) =>
  ({
    email: "cook@example.com",
    emailVerified,
    providerData: providers.map((providerId) => ({ providerId })),
  }) as unknown as Parameters<typeof emailNeedsConfirming>[0];

describe("what Settings offers each account", () => {
  it.each([
    [["password"], true, true, false],
    [["password"], false, true, true],
    [["google.com", "password"], true, true, false],
    [[], true, false, false],
    [["google.com"], true, false, false],
    // Google says so itself; never asked to confirm.
    [["apple.com"], false, false, false],
  ] as const)("%j, verified %s", (providers, verified, password, confirm) => {
    expect(hasPassword(account([...providers], verified))).toBe(password);
    expect(emailNeedsConfirming(account([...providers], verified))).toBe(confirm);
  });

  it("takes a password from Firebase's minimum up", () => {
    expect(newPasswordProblem("")).not.toBeNull();
    expect(newPasswordProblem("x".repeat(MIN_PASSWORD_LENGTH - 1))).not.toBeNull();
    expect(newPasswordProblem("x".repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });
});
