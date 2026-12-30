import { describe, expect, it } from "vitest";
import { emailNeedsConfirming, MIN_PASSWORD_LENGTH, newPasswordProblem, passwordStatus } from "@/lib/accountPassword";

const account = (providers: string[], emailVerified = true) =>
  ({
    email: "cook@example.com",
    emailVerified,
    providerData: providers.map((providerId) => ({ providerId })),
  }) as Parameters<typeof emailNeedsConfirming>[0];

describe("what Settings offers each account", () => {
  it.each([
    [["password"], true, "set", false],
    [["password"], false, "set", true],
    [["google.com", "password"], true, "set", false],
    [[], true, "none", false],
    [["google.com"], true, "provider", false],
    // Google says so itself; never asked to confirm.
    [["apple.com"], false, "provider", false],
  ] as const)("%j, verified %s", (providers, verified, status, confirm) => {
    expect(passwordStatus(account([...providers], verified))).toBe(status);
    expect(emailNeedsConfirming(account([...providers], verified))).toBe(confirm);
  });

  it("takes a password from Firebase's minimum up", () => {
    expect(newPasswordProblem("")).not.toBeNull();
    expect(newPasswordProblem("x".repeat(MIN_PASSWORD_LENGTH - 1))).not.toBeNull();
    expect(newPasswordProblem("x".repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });
});
