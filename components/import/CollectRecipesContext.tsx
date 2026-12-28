"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * A cookbook's Collect recipes, for what shows it on /print: its card in Add
 * recipes and the count on the Add buttons (CollectRecipes.tsx). Null outside
 * a cookbook, where the page can't open it (app/print/features/collect).
 */
export interface CollectRecipesEntry {
  /** `inside` Add recipes, its window turns to the collection's page and a
      back arrow returns; otherwise (the "⋯" menu) it has a window of its own. */
  open: (inside?: "add") => void;
  /** What Add recipes shows in place of itself, while opened from there. Its X
      closes the window, which is Add recipes' to do. */
  page: ((closeWindow: () => void) => ReactNode) | null;
  /** One step back on that page: Escape and the phone's Back. */
  back: () => void;
  /** Leaves it. */
  close: () => void;
  /** The book has a collection: its link has been made. */
  started: boolean;
  /** Needs Studio (or a bought book) to collect: marked with the crown. */
  locked: boolean;
  /** Sent recipes waiting for a decision. */
  waitingCount: number;
}

export const CollectRecipesContext = createContext<CollectRecipesEntry | null>(null);

export function useCollectRecipesEntry(): CollectRecipesEntry | null {
  return useContext(CollectRecipesContext);
}
