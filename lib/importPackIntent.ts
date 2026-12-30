import { localStore } from "@/lib/storage";
import { currentPagePath } from "@/lib/currentPagePath";

/**
 * "I pressed it, then you asked me to sign in." On a phone sign-in is a
 * redirect that reloads the page (lib/proUpgradeIntent.ts says why), so an
 * import pack's press is kept in local storage, short-lived and one-shot, like
 * Pro's plan choice. Closing the dialog drops it.
 */
const INTENT_KEY = "recipeprinter:import-pack-after-signin:v1";
const INTENT_TTL_MS = 30 * 60_000;

interface StoredImportPackIntent {
  at?: number;
  /** The page it was pressed on. */
  returnTo?: string | null;
}

export function rememberImportPackIntent(): void {
  localStore.setJson(INTENT_KEY, { at: Date.now(), returnTo: currentPagePath() } satisfies StoredImportPackIntent);
}

function readLive(nowMs: number): StoredImportPackIntent | null {
  const intent = localStore.getJson<StoredImportPackIntent>(INTENT_KEY);
  return intent && typeof intent.at === "number" && nowMs - intent.at <= INTENT_TTL_MS ? intent : null;
}

/** The page a waiting press was made on, without spending it. */
export function importPackIntentReturnPath(nowMs: number = Date.now()): string | null {
  return readLive(nowMs)?.returnTo ?? null;
}

/** Spends a pack press waiting on sign-in, if there is a fresh one. */
export function takeImportPackIntent(nowMs: number = Date.now()): boolean {
  const live = readLive(nowMs) !== null;
  localStore.remove(INTENT_KEY);
  return live;
}

/** The dialog was closed: a press waiting on sign-in is dropped. */
export function forgetImportPackIntent(): void {
  localStore.remove(INTENT_KEY);
}
