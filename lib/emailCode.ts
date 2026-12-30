"use client";

import { withAnonId } from "@/lib/parser";

/**
 * Email sign-in by a 6-digit code (CookPilot `recipePrinterEmailCodeSend` /
 * `recipePrinterEmailCodeVerify`). The code proves the cook owns the address, so
 * an account made this way is verified from the start.
 *
 * A code is no longer what everyone meets first: people left rather than go and
 * open their inbox (Amelia, 2026-12-29). `startEmailSignIn` asks which way in an
 * address has, and mails a code only to an account with no other.
 *
 * No retry on a dropped connection, unlike `callCookPilotParser`: sending twice
 * mails a second code (and replaces the first), and checking twice spends a try.
 */

export type SendCodeResult =
  | { status: "sent"; hasPassword: boolean }
  | { status: "use_provider"; provider: "google" | "apple" }
  | { status: "rate_limited"; retryAfterSec: number };

/** `new` and `password` mailed nothing. `sent` did: the account has no password
    (or CookPilot is still on the release that mails everyone). */
export type StartResult = SendCodeResult | { status: "new" } | { status: "password" };

export type VerifyCodeResult =
  /** `passwordRemoved`: the password was chosen before anyone had shown the
      address was theirs, so the code took it away. */
  | { status: "ok"; token: string; created: boolean; passwordRemoved?: boolean }
  | { status: "wrong"; attemptsLeft: number }
  | { status: "expired" }
  | { status: "locked" };

async function call<T>(name: string, data: Record<string, unknown>): Promise<T> {
  const [{ httpsCallable }, { getFns }] = await Promise.all([
    import("firebase/functions"),
    import("@/lib/firebase/functions"),
  ]);
  return (await httpsCallable(getFns(), name)(withAnonId(data))).data as T;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function startEmailSignIn(email: string): Promise<StartResult> {
  return call("recipePrinterEmailCodeSend", { email: normalizeEmail(email), passwordFirst: true });
}

export function sendEmailCode(email: string): Promise<SendCodeResult> {
  return call("recipePrinterEmailCodeSend", { email: normalizeEmail(email) });
}

export function verifyEmailCode(email: string, code: string): Promise<VerifyCodeResult> {
  return call("recipePrinterEmailCodeVerify", { email: normalizeEmail(email), code });
}

export { forgetPendingCode, readPendingCode, rememberPendingCode, type PendingCode } from "@/lib/emailCodePending";
