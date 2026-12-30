import { describe, expect, it } from "vitest";
import { hasPassword, MIN_PASSWORD_LENGTH, newPasswordProblem } from "@/lib/accountPassword";

const account = (providers: string[]) =>
  ({ providerData: providers.map((providerId) => ({ providerId })) }) as unknown as Parameters<typeof hasPassword>[0];

describe("what Settings offers each account", () => {
  it.each([
    [["password"], true],
    [["google.com", "password"], true],
    [[], false],
    [["google.com"], false],
    [["apple.com"], false],
  ] as const)("%j has a password to change: %s", (providers, password) => {
    expect(hasPassword(account([...providers]))).toBe(password);
  });

  it("takes a password from Firebase's minimum up", () => {
    expect(newPasswordProblem("")).not.toBeNull();
    expect(newPasswordProblem("x".repeat(MIN_PASSWORD_LENGTH - 1))).not.toBeNull();
    expect(newPasswordProblem("x".repeat(MIN_PASSWORD_LENGTH))).toBeNull();
  });
});
