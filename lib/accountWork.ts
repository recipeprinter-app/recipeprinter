import { forgetFinishedAdoption } from "@/lib/anonymousProjectAdoption";
import { clearShelfOf, shelfHoldsUnsaved } from "@/lib/localProjects";
import { forgetProjectCount } from "@/lib/projectCount";
import { forgetAllProjectIds } from "@/lib/projectIdentity";
import { localStore, UNTOUCHED_BOOK_KEY } from "@/lib/storage";
import { draftState, forgetWorkingDraft } from "@/lib/workingDraft";

/**
 * What an account leaves in this browser, asked and cleared when it signs out
 * (lib/sessionEnd). Loaded on that press only.
 *
 * Bought-cookbook markers stay: they hold project ids and nothing else, an id
 * never passes to another account (lib/workOwner), and dropping one early could
 * lock a book whose purchase the server hasn't recorded yet.
 */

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
  forgetProjectCount(uid);
  forgetFinishedAdoption();
  localStore.remove(UNTOUCHED_BOOK_KEY);
  const state = draftState();
  if (state?.uid === uid && state.atAccount) forgetWorkingDraft();
}
