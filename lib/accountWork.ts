import { forgetFinishedAdoption } from "@/lib/anonymousProjectAdoption";
import { forgetGiftDesigns } from "@/lib/gift";
import { holdsTheOnlyCopy, readAll, shelfOwner, writeAll } from "@/lib/localProjects";
import { saveOwed } from "@/lib/owedSaves";
import { forgetAllProjectIds } from "@/lib/projectIdentity";
import { localStore, UNTOUCHED_BOOK_KEY, UNTOUCHED_RECIPE_KEY } from "@/lib/storage";
import { holdsLocalPhotos, storedSnapshot, WORKING_DRAFT_KEY } from "@/lib/workingDraft";

/**
 * What an account leaves in this browser, asked and cleared when it signs out
 * (lib/sessionEnd). Loaded on that press only.
 *
 * Bought-cookbook markers stay: they hold project ids and nothing else, an id
 * never passes to another account (lib/workOwner), and dropping one early could
 * lock a book whose purchase the server hasn't recorded yet.
 */

/** Whether this browser holds changes `uid`'s account doesn't: a first save
    that never landed, or edits made after the last one that did. */
function shelfHoldsUnsaved(uid: string): boolean {
  return Object.values(readAll()).some(
    (entry) => shelfOwner(entry) === uid && (Number(entry.revision ?? 0) > 0 || saveOwed(entry.id, uid)),
  );
}

/** `uid` signed out: its copies of projects the account holds as they are go.
    The ones that exist nowhere else stay, for that account only. */
function clearShelfOf(uid: string): void {
  const kept = Object.entries(readAll()).filter(
    ([, entry]) => shelfOwner(entry) !== uid || !entry.heldByAccount || holdsTheOnlyCopy(entry),
  );
  if (kept.length !== Object.keys(readAll()).length) writeAll(Object.fromEntries(kept));
}

/** Whose work the device's snapshot is, and whether their account is missing
    some of it. `atAccount`: it holds this very version. Null for work begun
    signed out, or no snapshot. */
function draftState(): { uid: string; unsaved: boolean; atAccount: boolean } | null {
  const snapshot = storedSnapshot();
  if (!snapshot?.owner) return null;
  const owner = JSON.parse(snapshot.owner) as { projectId?: string; uid?: string };
  const base = JSON.parse(snapshot.base ?? "null") as { projectId?: string; unsaved?: boolean } | null;
  const meta = JSON.parse(snapshot.meta ?? "null") as { projectId?: string } | null;
  if (!owner.uid || owner.projectId !== meta?.projectId) return null;
  const known = base?.projectId === owner.projectId;
  return { uid: owner.uid, unsaved: known && Boolean(base?.unsaved), atAccount: known && !base?.unsaved && !holdsLocalPhotos(snapshot.queue + snapshot.meta) };
}

/** The account it belonged to signed out, and holds all of it. */
function forgetWorkingDraft(): void {
  localStore.remove(WORKING_DRAFT_KEY);
}

/** Whether signing `uid` out would leave changes only this browser has.
    `draft` is false when the page the draft belongs to has already answered. */
export function browserHoldsUnsaved(uid: string, { draft }: { draft: boolean }): boolean {
  if (shelfHoldsUnsaved(uid)) return true;
  if (!draft) return false;
  const state = draftState();
  return state?.uid === uid && state.unsaved;
}

/** `uid` has signed out. What only this browser has stays, for `uid` alone. */
export function clearAccountFromBrowser(uid: string): void {
  clearShelfOf(uid);
  forgetAllProjectIds();
  // The account menu counted projects until 2027-01-01.
  localStore.remove(`recipeprinter:project-count:v1:${uid}`);
  forgetFinishedAdoption();
  forgetGiftDesigns();
  localStore.remove(UNTOUCHED_BOOK_KEY);
  localStore.remove(UNTOUCHED_RECIPE_KEY);
  const state = draftState();
  if (state?.uid === uid && state.atAccount) forgetWorkingDraft();
}
