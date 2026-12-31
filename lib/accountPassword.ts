import type { User } from "firebase/auth";

/** Firebase's own minimum, checked here so a short one is answered at once. */
export const MIN_PASSWORD_LENGTH = 6;

/** What to say about a password someone is choosing, or null when it will do. */
export function newPasswordProblem(password: string): string | null {
  if (!password) return "Choose a password.";
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  return null;
}

/** Not an account made with a code, or one that signs in with Google or Apple. */
export function hasPassword(user: Pick<User, "providerData">): boolean {
  return user.providerData.some((provider) => provider.providerId === "password");
}

/** Signed up with a password and has never shown the address is theirs, so a
    typo in it would only come out when they needed a reset email. */
export function emailNeedsConfirming(
  user: Pick<User, "providerData" | "emailVerified">,
): boolean {
  return hasPassword(user) && !user.emailVerified;
}
