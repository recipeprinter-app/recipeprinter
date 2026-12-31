import { sessionStore } from "@/lib/storage";
import { OWNER_SESSION_KEY, saveWorkingDraft } from "@/lib/workingDraft";

/**
 * Whose work the browser is holding.
 *
 * A browser outlives the account signed in to it. Until 2026-12-30 nothing it
 * kept said whose it was, so signing out left the account's book on screen, and
 * the next person to sign in was given a copy of it: to the save it looked the
 * same as work begun signed out, which signing in is meant to keep.
 *
 * So the working copy records its account the moment a signed-in cook has it
 * (`claimWorkingCopy`), and the shelf's copies carry it (`ownerUid`,
 * lib/localProjects). The one rule everything asks is `mayUse`:
 *
 *  - no owner: begun signed out. Whoever signs in next keeps it. That is the
 *    signed-out visitor becoming an account, and it is on purpose.
 *  - an owner: that account's, and nobody else's. Signed out, it is still open
 *    in the tab that had it (`mustClose`), and listed or filed for nobody else.
 *
 * Per project id, so a new project, which always takes a new id, starts with no
 * owner without anything having to clear the last one.
 */

interface OwnerRecord {
  projectId: string;
  uid: string;
}

/** The account the working copy of `projectId` belongs to, or null for work
    begun signed out (and for a copy kept by a release before this existed). */
export function workingCopyOwner(projectId: string | null | undefined): string | null {
  if (!projectId) return null;
  const record = sessionStore.getJson<OwnerRecord>(OWNER_SESSION_KEY);
  return record && record.projectId === projectId && typeof record.uid === "string" && record.uid ? record.uid : null;
}

/** This tab's working copy of `projectId` is `uid`'s from now on. */
export function claimWorkingCopy(projectId: string, uid: string): void {
  if (workingCopyOwner(projectId) === uid) return;
  sessionStore.setJson(OWNER_SESSION_KEY, { projectId, uid } satisfies OwnerRecord);
  saveWorkingDraft();
}

/** Whether `uid` (null when signed out) may see, open or save work owned by `owner`. */
export function mayUse(owner: string | null | undefined, uid: string | null | undefined): boolean {
  return !owner || owner === uid;
}

/** A save would have put one account's work into another's. Nothing was written. */
export class WorkBelongsToAnotherAccountError extends Error {
  readonly code = "other_account";
  constructor() {
    super("This project belongs to another account.");
    this.name = "WorkBelongsToAnotherAccountError";
  }
}

/**
 * Whether work owned by `owner` has to leave the screen, given who is signed in
 * (`uid`, null for nobody): only for somebody else. Signed out, the cook at the
 * screen is still the one whose work it is, so it stays up (Amelia, 2026-12-31).
 */
export function mustClose(owner: string | null, uid: string | null): boolean {
  return Boolean(owner) && uid !== null && owner !== uid;
}
