"use client";

import { createContext, useContext } from "react";

/**
 * A cookbook's Collect recipes, for what shows it on /print: its card in Add
 * recipes and the count on the Add buttons (CollectRecipes.tsx). Null outside
 * a cookbook, where the page can't open it (app/print/features/collect).
 */
export interface CollectRecipesEntry {
  open: () => void;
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
