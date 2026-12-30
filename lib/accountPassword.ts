import type { User } from "firebase/auth";

/** Firebase's own minimum, checked here so a short one is answered at once. */
export const MIN_PASSWORD_LENGTH = 6;

/** What to say about a password someone is choosing, or null when it will do. */
export function newPasswordProblem(password: string): string | null {
  if (!password) return "Choose a password.";
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  return null;
}

/**
 * Whether this account signs in with a password: it has one, it could add one,
 * or it signs in with Google or Apple and is never asked for one.
 */
export type PasswordStatus = "set" | "none" | "provider";

export function passwordStatus(user: Pick<User, "email" | "providerData">): PasswordStatus {
  const providers = user.providerData.map((provider) => provider.providerId);
  if (providers.includes("password")) return "set";
  return providers.length > 0 || !user.email ? "provider" : "none";
}

/** Signed up with a password and has never shown the address is theirs, so a
    typo in it would only come out when they needed a reset email. */
export function emailNeedsConfirming(
  user: Pick<User, "email" | "providerData" | "emailVerified">,
): boolean {
  return passwordStatus(user) === "set" && !user.emailVerified;
}
