"use client";

import { useEffect, useRef } from "react";
import { printProjectFingerprint } from "@/lib/printSave";
import type { PrintLayoutSettings } from "@/lib/printProjects";
import { isSingleRecipe, normalizeProjectMeta, type ProjectMeta } from "@/lib/project";
import { localStore, UNTOUCHED_BOOK_KEY, UNTOUCHED_RECIPE_KEY } from "@/lib/storage";
import type { QueueItem } from "@/types/recipe";

interface NewBook {
  projectId: string;
  fingerprint: string;
}

interface ArrivedRecipe extends NewBook {
  recipeId: string;
}

/**
 * Whether the open cookbook is exactly as it was made: no recipe or page in
 * it, and nothing changed. Such a book isn't saved until the cook does
 * something with it (`keepsItself`), or asks for it to be saved.
 *
 * It compares against the book as it was built, so every kind of edit counts
 * without a list of them. A book with no record (one from before this, or
 * storage that refuses) is never called untouched: it saves as it always did.
 */
export function useUntouchedBook({ projectId, cookbookMode, building, items, meta, layout }: {
  projectId: string;
  cookbookMode: boolean;
  building: boolean;
  items: QueueItem[] | null;
  meta: ProjectMeta;
  layout: () => PrintLayoutSettings;
}): boolean {
  const recordRef = useRef<NewBook | null | undefined>(undefined);
  if (recordRef.current === undefined) recordRef.current = localStore.getJson<NewBook>(UNTOUCHED_BOOK_KEY);
  const empty = !items?.length;
  // Which Add tab was last open is remembered here too, and is no edit. As a
  // reload would read it: that fills in defaults, which are no edit either.
  const fingerprint = () =>
    printProjectFingerprint([], { ...normalizeProjectMeta(meta), lastImportSource: undefined }, layout());

  // The commit that turned this project into a cookbook holds the whole new
  // book: the build sets all of it at once (features/cookbook/useCookbookBuild).
  const wasCookbookRef = useRef(cookbookMode);
  const justMade = cookbookMode && !wasCookbookRef.current && building && empty;
  if (justMade) recordRef.current = { projectId, fingerprint: fingerprint() };
  useEffect(() => {
    wasCookbookRef.current = cookbookMode;
    if (justMade) localStore.setJson(UNTOUCHED_BOOK_KEY, recordRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `justMade` is this same change
  }, [cookbookMode]);

  const record = recordRef.current;
  return Boolean(cookbookMode && empty && record && record.projectId === projectId && record.fingerprint === fingerprint());
}

/**
 * Whether the one recipe open has been changed since it arrived: its words,
 * its photo, its theme, size or settings. That is worth keeping for the next
 * time it is printed, so a signed-in cook's saves itself from then
 * (`keepsItself`; Amelia, 2027-01-01). Only opened or printed, it is a quick
 * print and nothing is saved, as before.
 *
 * How it arrived is kept as a short code, never its words.
 */
export function useEditedRecipe({ projectId, cookbookMode, settled, items, meta, layout }: {
  projectId: string;
  cookbookMode: boolean;
  /** The page knows what is open, and nothing is still loading into it. */
  settled: boolean;
  items: QueueItem[] | null;
  meta: ProjectMeta;
  layout: () => PrintLayoutSettings;
}): boolean {
  const recordRef = useRef<ArrivedRecipe | null | undefined>(undefined);
  if (recordRef.current === undefined) recordRef.current = localStore.getJson<ArrivedRecipe>(UNTOUCHED_RECIPE_KEY);
  const recipe = isSingleRecipe({ cookbookMode, recipeCount: items?.length ?? 0 }) ? items![0] : undefined;
  const ready = settled && recipe?.status === "ready" && Boolean(recipe.recipe);
  const now = ready
    ? codeOf(
        printProjectFingerprint(
          [{ id: recipe.id, recipe: recipe.recipe } as QueueItem],
          // The page files the recipe in a section by itself, just after it lands.
          { ...normalizeProjectMeta(meta), sections: [], lastImportSource: undefined },
          layout(),
        ),
      )
    : null;
  // Another recipe taking its place is one that has just arrived, not an edit:
  // a new project can have its id a moment before its own recipe is in it.
  const recipeId = recipe?.id ?? "";
  const known = recordRef.current?.projectId === projectId && recordRef.current.recipeId === recipeId;
  if (now && !known) recordRef.current = { projectId, recipeId, fingerprint: now };
  useEffect(() => {
    if (now && !known) localStore.setJson(UNTOUCHED_RECIPE_KEY, recordRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it arrives
  }, [Boolean(now), projectId, recipeId]);
  return Boolean(now && recordRef.current!.fingerprint !== now);
}

function codeOf(text: string): string {
  let code = 0x811c9dc5;
  for (let at = 0; at < text.length; at += 1) code = Math.imul(code ^ text.charCodeAt(at), 0x01000193);
  return `${text.length}.${(code >>> 0).toString(36)}`;
}
