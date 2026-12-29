import { useSyncExternalStore } from "react";
import { localStore } from "@/lib/storage";

/**
 * Whether Add recipes opens on the Paprika import. It does for someone who
 * came from one of the Paprika pages (/print-paprika-recipes with an export,
 * or a cookbook started from /paprika-to-cookbook), in everything they make,
 * until they bring a recipe in some other way (Amelia, 2026-12-29). Closing
 * the dialog, looking at another source or reloading doesn't end it.
 *
 * Kept on the device, not with the project: they may leave to make the export
 * in Paprika and come back later. Its own key, because
 * `PrintProjectSettings.lastImportSource` is saved with every project and
 * releases already out read only the four tabs from it.
 */
const KEY = "recipeprinter:paprika-lead:v1";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function startPaprikaLead(): void {
  localStore.set(KEY, "1");
  listeners.forEach((listener) => listener());
}

export function endPaprikaLead(): void {
  localStore.remove(KEY);
  listeners.forEach((listener) => listener());
}

/** A recipe came in through `method`: any but a Paprika export ends it. */
export function notePaprikaLeadImport(method: string): void {
  if (method !== "paprika") endPaprikaLead();
}

export function paprikaLeads(): boolean {
  return localStore.get(KEY) === "1";
}

export function usePaprikaLeads(): boolean {
  return useSyncExternalStore(subscribe, paprikaLeads, () => false);
}
