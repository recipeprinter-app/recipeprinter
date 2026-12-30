/**
 * Recipes picked together that the free imports ran out partway through (14
 * from Paprika with 10 imports left holds 4). They wait here, in this tab, and
 * go into the same project once its imports are unlimited, so nobody picks
 * them twice (app/print/state/followUps.ts `useHeldImports`).
 *
 * Kept in session storage because signing in and paying can reload the page,
 * and in memory for a browser that can't store them.
 */
import { sessionStore } from "@/lib/storage";
import type { QueueItem } from "@/types/recipe";

export interface HeldImports {
  /** The project they were picked for: never added to a different one. */
  projectId: string;
  recipes: QueueItem[];
}

const STORAGE_KEY = "recipeprinter:held-imports:v1";

let held: HeldImports | null | undefined;
const listeners = new Set<() => void>();

export function heldImports(): HeldImports | null {
  if (held !== undefined) return held;
  held = null;
  try {
    const parsed = JSON.parse(sessionStore.get(STORAGE_KEY) ?? "null") as Partial<HeldImports> | null;
    if (parsed && typeof parsed.projectId === "string" && Array.isArray(parsed.recipes) && parsed.recipes.length > 0) {
      held = { projectId: parsed.projectId, recipes: parsed.recipes };
    }
  } catch {
    /* Unreadable is nothing held. */
  }
  return held;
}

function set(next: HeldImports | null): void {
  held = next;
  if (next) sessionStore.set(STORAGE_KEY, JSON.stringify(next));
  else sessionStore.remove(STORAGE_KEY);
  listeners.forEach((listener) => listener());
}

/** Holds these too. Another project's are let go: one project waits at a time. */
export function holdImports(projectId: string, recipes: QueueItem[]): void {
  if (recipes.length === 0) return;
  const current = heldImports();
  const before = current?.projectId === projectId ? current.recipes : [];
  const known = new Set(before.map((recipe) => recipe.id));
  set({ projectId, recipes: [...before, ...recipes.filter((recipe) => !known.has(recipe.id))] });
}

export function clearHeldImports(): void {
  if (heldImports()) set(null);
}

/** How many of these are held: picked and kept, so not still to be picked. */
export function heldAmong(recipes: readonly QueueItem[]): number {
  const ids = new Set(heldImports()?.recipes.map((recipe) => recipe.id));
  return recipes.filter((recipe) => ids.has(recipe.id)).length;
}

export function subscribeHeldImports(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forgets what's in memory, as a reload does. */
export function reloadHeldImportsForTest(): void {
  held = undefined;
}
