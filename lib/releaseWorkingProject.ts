import { fileProjectLocally, fileRefusedCopy } from "@/lib/localProjects";
import type { ProjectMeta } from "@/lib/project";
import { forgetAllProjectIds } from "@/lib/projectIdentity";
import { accountHoldsWorkingCopy, markWorkingCopyEdited, workingCopyRefused } from "@/lib/workingBase";
import { holdsLocalPhotos } from "@/lib/workingDraft";
import type { QueueItem } from "@/types/recipe";

/**
 * Sets the open project aside so a NEW one can start from nothing.
 *
 * The recipe queue and the project identity are two separate stores, and
 * `startNewProject` only replaces the identity. Starting "new" without emptying
 * the queue therefore hands the fresh project every recipe the device was last
 * holding: a 70-recipe cookbook became a 70-card "new" recipe-cards project, and
 * once autosave ran, a second saved copy of the book.
 *
 * The working copy is filed to the on-device shelf first, in the same order the
 * front door uses when it releases a project (components/PrinterWorkspace), so
 * the previous book stays in the library under its own id. Returns whether the
 * queue was cleared. It is not when the shelf cannot be written to (private
 * mode, quota): the cook asked for a blank page, not for their book to be
 * deleted, and a slightly stale queue is the far better failure.
 *
 * A queue with nothing printable in it has nothing to file and nothing to lose,
 * so it is simply cleared. Nor does a book the account already holds exactly as
 * it is: a big one (a 1,400-recipe library) is more than the shelf can ever
 * take, and refusing to release it left every way of starting something new
 * doing nothing at all.
 */
export function releaseWorkingProject(
  items: QueueItem[],
  meta: ProjectMeta,
  clear: () => void,
): boolean {
  const hasPrintable = items.some((item) => item.status === "ready" && item.recipe);
  // Asked either way: a cookbook with no recipes yet can still hold unsaved work.
  const filed = fileProjectLocally(items, meta);
  if (hasPrintable && !filed && !accountHoldsWorkingCopy(meta.projectId)) return false;
  if (items.length > 0) clear();
  return true;
}

/**
 * Starts a new project in place of the open one, or doesn't start it at all.
 *
 * `start` mints a fresh project id, and autosave writes whatever the queue
 * holds to that id. So a new project started while the open book is still in
 * the queue is a second saved copy of that book under a new id. "New
 * cookbook" on /projects did exactly that: it ignored the release's answer
 * (2026-12-09). Returns whether the new project started, so the caller can say
 * why it didn't.
 */
export function startInPlaceOfWorkingProject(
  items: QueueItem[],
  meta: ProjectMeta,
  clear: () => void,
  start: () => void,
): boolean {
  if (!releaseWorkingProject(items, meta, clear)) return false;
  start();
  return true;
}

/**
 * Takes `owner`'s project off the screen because they signed out, or someone
 * else signed in (lib/workOwner). What their account holds is simply closed;
 * anything it doesn't is filed on this browser first, for them alone.
 *
 * Returns false, with everything left where it was, when there is something to
 * file and the browser has no room for it. Losing it would be worse than
 * leaving it up, and a save into the wrong account is still refused.
 */
export function closeAccountWork(
  items: QueueItem[],
  meta: ProjectMeta,
  owner: string,
  clear: () => void,
  start: () => void,
): boolean {
  // Its version is saved, but a photo in it only ever got as far as this browser.
  if (holdsLocalPhotos(JSON.stringify([items, meta]))) markWorkingCopyEdited();
  if (!accountHoldsWorkingCopy(meta.projectId)) {
    const filed = workingCopyRefused(meta.projectId) ? fileRefusedCopy(items, meta, owner) : fileProjectLocally(items, meta);
    if (!filed && items.some((item) => item.status === "ready" && item.recipe)) return false;
  }
  clear();
  start();
  // The next person's recipes must not file into one of these projects.
  forgetAllProjectIds();
  return true;
}
