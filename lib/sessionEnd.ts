import { signOut, type Auth } from "firebase/auth";
import { localStore } from "@/lib/storage";
import { onWorkSettled, workInProgress } from "@/lib/workInProgress";
import { noteSignedIn, noteSignedOut } from "@/lib/signedOutAccounts";

/**
 * Why a signed-in session ended: the person pressed Sign out, or Firebase
 * dropped it on its own (it does that when the server calls the session
 * revoked or the account disabled).
 *
 * Kept in storage, not memory, because Firebase signs every tab out together:
 * a Sign out pressed in one tab must not read as Firebase's doing in the
 * others.
 */
const SIGN_OUT_PRESSED_KEY = "recipeprinter:sign-out-pressed-at:v1";
/** Long enough for every open tab to hear about it. */
const PRESSED_WINDOW_MS = 30_000;
/** How long Sign out waits for a save before asking instead. */
export const SAVE_WAIT_MS = 10_000;

/** Saves what the open page holds, and answers whether the account has it all. */
type SaveFirst = () => Promise<boolean>;
const savers = new Set<SaveFirst>();

/** A page holding work an account may not have yet says how to save it. */
export function saveBeforeSignOut(save: SaveFirst): () => void {
  savers.add(save);
  return () => void savers.delete(save);
}

const within = <T>(work: Promise<T>, fallback: T): Promise<T> =>
  Promise.race([work.catch(() => fallback), new Promise<T>((resolve) => setTimeout(() => resolve(fallback), SAVE_WAIT_MS))]);

/** A save begun on a page just left is still on its way. */
const saveUnderWay = () =>
  new Promise<void>((resolve) => {
    if (!workInProgress().includes("save")) return resolve();
    const stop = onWorkSettled(() => {
      stop();
      resolve();
    });
  });

/** Whether `uid`'s account holds everything this browser does, saving first
    what can be saved. Never longer than two waits. */
export async function workIsSaved(uid: string): Promise<boolean> {
  const answers = await Promise.all([...savers].map((save) => within(save(), false)));
  if (answers.includes(false)) return false;
  await within(saveUnderWay(), undefined);
  // If this can't load, sign out anyway: nothing it would warn about is lost.
  const browser = await import("@/lib/accountWork").catch(() => null);
  return !browser?.browserHoldsUnsaved(uid, { draft: answers.length === 0 });
}

/**
 * Every Sign out button goes through this (components/SignOut), so work is
 * saved before the account that owns it leaves, its projects close in every
 * tab, and a sign-out is never counted as one Firebase did on its own.
 *
 * Answers "unsaved", still signed in, when something couldn't be saved. With
 * `anyway` it goes ahead: that work stays in this browser for this account.
 */
export async function signOutOnPurpose(
  auth: Auth,
  { anyway = false, leaving }: { anyway?: boolean; /** Just before it happens. */ leaving?: () => void } = {},
): Promise<"signed_out" | "unsaved"> {
  const uid = auth.currentUser?.uid ?? null;
  if (uid && !anyway && !(await workIsSaved(uid))) return "unsaved";
  leaving?.();
  localStore.set(SIGN_OUT_PRESSED_KEY, String(Date.now()));
  if (uid) noteSignedOut(uid);
  try {
    await signOut(auth);
  } catch (error) {
    localStore.remove(SIGN_OUT_PRESSED_KEY);
    if (uid) noteSignedIn(uid);
    throw error;
  }
  if (uid) await import("@/lib/accountWork").then((work) => work.clearAccountFromBrowser(uid)).catch(() => undefined);
  return "signed_out";
}

export function sessionEndCause(now = Date.now()): "sign_out" | "firebase" {
  const pressedAt = Number(localStore.get(SIGN_OUT_PRESSED_KEY));
  return Number.isFinite(pressedAt) && pressedAt > 0 && now - pressedAt < PRESSED_WINDOW_MS
    ? "sign_out"
    : "firebase";
}
