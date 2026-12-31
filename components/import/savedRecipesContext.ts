"use client";

import { createContext, useContext } from "react";
import type { QueueItem } from "@/types/recipe";

/**
 * Where picks from the cook's other projects go (components/import/SavedRecipesSource.tsx). In a
 * file of its own because /print provides it from first load, and the list itself is only wanted
 * once Add recipe is open.
 */
export interface SavedRecipesSourceConfig {
  /** Null signed out, when the list is this browser's own imports. */
  uid: string | null;
  /** The project being added to, left out of the list. */
  currentProjectId: string;
  /** Adds the copies. Free accounts may pick several here: they are
      previewed, and printing more than one is what asks for Pro. */
  onAdd: (items: QueueItem[]) => number | Promise<number>;
}

export const SavedRecipesContext = createContext<SavedRecipesSourceConfig | null>(null);

export function useSavedRecipesSource(): SavedRecipesSourceConfig | null {
  return useContext(SavedRecipesContext);
}
