import { localStore } from "@/lib/storage";

// Accounts signed out of on purpose.
//
// Firebase can end a session by itself, and then the work stays on screen: it
// is still that cook's, and signing back in carries on. After Sign out it must
// go, in every tab, including one that was asleep and hears about it an hour
// later. So the press is kept per account until that account signs in again,
// rather than for the few seconds `sessionEndCause` needs.
//
// Apart from lib/workOwner because every page notes a sign-in, and only the ones
// that hold work need the rest.

const SIGNED_OUT_KEY = "recipeprinter:signed-out-accounts:v1";
const MAX_SIGNED_OUT = 10;

/** Whether `uid` pressed Sign out here and hasn't signed in since. */
export function hasSignedOut(uid: string): boolean {
  return signedOutAccounts()[uid] !== undefined;
}

function signedOutAccounts(): Record<string, number> {
  const stored = localStore.getJson<Record<string, number>>(SIGNED_OUT_KEY);
  return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}

export function noteSignedOut(uid: string, now = Date.now()): void {
  const newest = Object.entries({ ...signedOutAccounts(), [uid]: now }).sort((a, b) => b[1] - a[1]);
  localStore.setJson(SIGNED_OUT_KEY, Object.fromEntries(newest.slice(0, MAX_SIGNED_OUT)));
}

/** Signed in (again), or the sign-out didn't go through. */
export function noteSignedIn(uid: string): void {
  const { [uid]: was, ...rest } = signedOutAccounts();
  if (was !== undefined) localStore.setJson(SIGNED_OUT_KEY, rest);
}
