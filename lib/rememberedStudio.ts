"use client";

import { localStore } from "@/lib/storage";

/**
 * Whether the account signed in here had Studio the last time its plan was
 * read, so a line that depends on it can show at once instead of waiting for
 * Firebase and RevenueCat on every visit (components/StudioCookbookPrice).
 *
 * Only for choosing words. It can be out of date, so nothing it says may
 * unlock anything. Written by `checkOwnsStudio`, cleared at sign-out
 * (lib/cookPilotSession), so it never outlives the account it describes.
 */
export const REMEMBERED_STUDIO_KEY = "recipeprinter:owns-studio:v1";

const listeners = new Set<() => void>();

/** Null when no plan has been read yet for the account signed in here. */
export function readRememberedStudio(): boolean | null {
  const stored = localStore.get(REMEMBERED_STUDIO_KEY);
  return stored === "true" ? true : stored === "false" ? false : null;
}

export function rememberStudio(owns: boolean): void {
  if (readRememberedStudio() === owns) return;
  localStore.set(REMEMBERED_STUDIO_KEY, String(owns));
  listeners.forEach((listener) => listener());
}

export function forgetStudio(): void {
  if (readRememberedStudio() === null) return;
  localStore.remove(REMEMBERED_STUDIO_KEY);
  listeners.forEach((listener) => listener());
}

export function onRememberedStudioChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
