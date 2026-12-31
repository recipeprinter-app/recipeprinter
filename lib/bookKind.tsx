"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { binderArrival, onArrivalChange } from "@/lib/arrival";

/**
 * A recipe binder is a cookbook with other words: the same project, pages,
 * plan and price, called a binder with sections. The screens are written once,
 * for a cookbook, and `say` gives a binder its words, so the two can't drift
 * apart. Not for what a plan includes everywhere ("Create unlimited
 * cookbooks"), nor for anything the cook typed.
 */
export type BookKind = "cookbook" | "binder";

export interface BookWords {
  kind: BookKind;
  say: (text: string) => string;
}

const BINDER_WORDS: ReadonlyArray<[RegExp, string]> = [
  [/cookbook/g, "binder"],
  [/Cookbook/g, "Binder"],
  [/chapter/g, "section"],
  [/Chapter/g, "Section"],
];

const WORDS: Record<BookKind, BookWords> = {
  cookbook: { kind: "cookbook", say: (text) => text },
  binder: { kind: "binder", say: (text) => BINDER_WORDS.reduce((said, [from, to]) => said.replace(from, to), text) },
};

export const wordsFor = (kind: BookKind): BookWords => WORDS[kind];

/** The book open now: saved as a binder, or begun as one in this tab. */
export function bookKindOf(meta: { bookKind?: "binder"; projectId?: string }): BookKind {
  return meta.bookKind === "binder" || binderArrival(meta.projectId) ? "binder" : "cookbook";
}

export function useBookKindOf(meta: { bookKind?: "binder"; projectId?: string }): BookKind {
  return useSyncExternalStore(onArrivalChange, () => bookKindOf(meta), () => "cookbook");
}

const BookWordsContext = createContext<BookWords>(WORDS.cookbook);

export function BookWordsProvider({ kind, children }: { kind: BookKind; children: ReactNode }) {
  return <BookWordsContext.Provider value={WORDS[kind]}>{children}</BookWordsContext.Provider>;
}

export const useBookKindWords = (): BookWords => useContext(BookWordsContext);
