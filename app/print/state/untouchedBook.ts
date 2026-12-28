"use client";

import { useEffect, useRef } from "react";
import { printProjectFingerprint } from "@/lib/printSave";
import type { PrintLayoutSettings } from "@/lib/printProjects";
import { normalizeProjectMeta, type ProjectMeta } from "@/lib/project";
import { localStore } from "@/lib/storage";
import type { QueueItem } from "@/types/recipe";

/** The last new cookbook made in this browser, as it was made. On the device,
    because the working copy comes back after a reload or in a new tab too. */
const UNTOUCHED_BOOK_KEY = "recipeprinter:untouched-book:v1";

interface NewBook {
  projectId: string;
  fingerprint: string;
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
