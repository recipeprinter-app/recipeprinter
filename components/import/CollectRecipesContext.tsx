"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * A cookbook's Collect recipes, for what shows it on /print: its card in Add
 * recipes and the count on the Add buttons (CollectRecipes.tsx). Null outside
 * a cookbook, where the page can't open it (app/print/features/collect).
 */
export interface CollectRecipesEntry {
  /** Fills the window, with Add recipes underneath to go back to. */
  open: () => void;
  /** Pressed, and not showing yet: the cookbook is being saved first, or its
      code is on its way. */
  opening: boolean;
  /** The collection over Add recipes, while open. Adding what was
      sent closes both, which is Add recipes' to do. */
  page: ((closeWindow: () => void) => ReactNode) | null;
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
