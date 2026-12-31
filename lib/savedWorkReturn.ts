import { track } from "@/lib/analytics";
import { sessionStore } from "@/lib/storage";
import type { QueueItem } from "@/types/recipe";

/**
 * Cooks coming back to work they left: `saved_work_reopened` when it is on the
 * print page again on a later day, `saved_work_edited` when they then change a
 * recipe in it. What else they do next (print, import, buy) has its own events.
 *
 * Most of that work was never in an account: it is whatever the browser still
 * held. Counting only books opened from Projects would miss it.
 */

const SENT_KEY = "recipeprinter:saved-work-return:v1";

type Reopened = { work: string; from: "account" | "browser"; days: number; recipes: Set<string> };
let reopened: Reopened | null = null;

/** Midnights passed, on the cook's own clock: last night to this morning is one. */
function calendarDaysSince(then: number, now: number): number {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  return Math.round((midnight(now) - midnight(then)) / 86_400_000);
}

/** Once per work and day in a tab: a reload isn't another return. */
function firstToday(what: string, now: number): boolean {
  const day = new Date(now).toDateString();
  const sent = sessionStore.getJson<{ day?: string; what?: string[] }>(SENT_KEY);
  const before = sent?.day === day && Array.isArray(sent.what) ? sent.what : [];
  if (before.includes(what)) return false;
  sessionStore.setJson(SENT_KEY, { day, what: [...before, what] });
  return true;
}

/** Work is on the print page that was there before this visit, or not
    (`savedAt` null: it just arrived). Replaces whatever was open before it. */
export function noteWorkOnPage(
  work: { id: string; from: "account" | "browser"; savedAt: number | null; cookbook: boolean; items: QueueItem[] },
  now = Date.now(),
): void {
  reopened = null;
  const recipes = new Set(work.items.filter((item) => item.recipe).map((item) => item.id));
  const days = work.savedAt ? calendarDaysSince(work.savedAt, now) : 0;
  if (days < 1 || recipes.size === 0) return;
  reopened = { work: work.id, from: work.from, days, recipes };
  if (!firstToday(`reopened ${work.id}`, now)) return;
  track("saved_work_reopened", { from: work.from, daysSinceSaved: days, cookbook: work.cookbook, recipes: recipes.size });
}

/** A cook changed a recipe (lib/queue `updateRecipe`). Counts when it came back with the work. */
export function noteReturnedRecipeEdited(recipeId: string, now = Date.now()): void {
  if (!reopened?.recipes.has(recipeId) || !firstToday(`edited ${reopened.work}`, now)) return;
  track("saved_work_edited", { from: reopened.from, daysSinceSaved: reopened.days });
}
