import { onCookPilotSignedInChange, readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import { loadLocalProjects, shelfOwner } from "@/lib/localProjects";
import { loadPrintProjectSummaries, summarizePrintProject } from "@/lib/printProjects";
import { localStore } from "@/lib/storage";
import { mayUse } from "@/lib/workOwner";
import type { PrintProject, PrintProjectSummary } from "@/types/recipe";

/**
 * "Pick up where you left off" on the home page: which one project it names,
 * and whose (Amelia, 2026-12-31). Signed out it is the latest work begun signed
 * out in this browser; signed in, the latest of the account's and that. Older
 * unsaved work isn't offered anywhere (`listableLocalProjects`).
 *
 * Keeps nothing of its own. Firebase loads only for a browser that was signed
 * in, so a new visitor's home page still never asks for it.
 */

/**
 * When copies in the browser began to say whose they were (PR 780). An older
 * one with no owner could have been an account's, so it is never named.
 */
export const OWNERS_RECORDED_AT = Date.UTC(2026, 11, 31, 3);

/** An account read slower than this says so; it still shows when it arrives. */
const SLOW_READ_MS = 10_000;

export type PickUp =
  /** Nothing to offer. */
  | { state: "none" }
  /** There may be something; not known yet. */
  | { state: "waiting" }
  /** Signed in, and the account couldn't be read. Never "you have nothing". */
  | { state: "unread" }
  | { state: "project"; project: PrintProjectSummary; signedIn: boolean };

type ShelfEntry = PrintProjectSummary & { heldByAccount?: boolean };

const editedAt = (project: PrintProjectSummary) => Number(project.updatedAt ?? project.createdAt ?? 0);

/** The one project to offer `uid` (null signed out), or null. */
export function projectToPickUp({
  uid,
  shelf,
  account,
  ownerOf,
}: {
  uid: string | null;
  /** This browser's copies. */
  shelf: readonly ShelfEntry[];
  /** Every project in the account. Empty signed out. */
  account: readonly PrintProjectSummary[];
  ownerOf: (entry: ShelfEntry) => string | null;
}): PrintProjectSummary | null {
  const mine = shelf.filter((entry) => {
    const owner = ownerOf(entry);
    return mayUse(owner, uid) && (owner !== null || editedAt(entry) >= OWNERS_RECORDED_AT);
  });
  const byId = new Map(mine.map((entry) => [entry.id, entry]));
  const inAccount = new Set(account.map((project) => project.id));
  const candidates = [
    // The account's own description, unless this browser holds edits made on
    // top of that very version (lib/unsavedLocalCopy opens those).
    ...account.map((project) => {
      const here = byId.get(project.id);
      return here && Number(here.revision ?? 0) > 0 && here.revision === project.revision ? here : project;
    }),
    // A copy that came from an account that no longer lists it was deleted.
    ...mine.filter((entry) => !inAccount.has(entry.id) && !entry.heldByAccount && !(Number(entry.revision ?? 0) > 0)),
  ];
  return candidates.reduce<PrintProjectSummary | null>(
    (latest, project) => (!latest || editedAt(project) > editedAt(latest) ? project : latest),
    null,
  );
}

function pickFrom(uid: string | null, account: readonly PrintProjectSummary[]): PickUp {
  const shelf = loadLocalProjects(uid).map((entry) => ({
    ...summarizePrintProject(entry),
    heldByAccount: entry.heldByAccount,
  }));
  const project = projectToPickUp({ uid, shelf, account, ownerOf: (entry) => shelfOwner(entry as unknown as PrintProject) });
  return project ? { state: "project", project, signedIn: uid !== null } : { state: "none" };
}

/**
 * Tells `show` what to offer, now and whenever who is signed in changes, here
 * or in another tab. Nothing of an account's stays up once it has signed out.
 */
export function watchPickUp(show: (pickUp: PickUp) => void): () => void {
  /** Raised by every restart, so an answer for whoever was here before is dropped. */
  let turn = 0;
  let stopAuth: (() => void) | null = null;
  let signedIn = false;

  async function readAccount(uid: string, mine: number) {
    show({ state: "waiting" });
    const slow = setTimeout(() => mine === turn && show({ state: "unread" }), SLOW_READ_MS);
    const answer = await loadPrintProjectSummaries(uid)
      .then((account) => pickFrom(uid, account))
      .catch((): PickUp => ({ state: "unread" }));
    clearTimeout(slow);
    if (mine === turn) show(answer);
  }

  function restart() {
    const mine = (turn += 1);
    stopAuth?.();
    stopAuth = null;
    // A browser that blocks storage keeps no work and no sign-in.
    signedIn = localStore.available() && readCookPilotWasSignedIn();
    if (!signedIn) {
      show(pickFrom(null, []));
      return;
    }
    show({ state: "waiting" });
    // Firebase itself can fail to arrive or to answer, and that wait ends too.
    const slow = setTimeout(() => mine === turn && show({ state: "unread" }), SLOW_READ_MS);
    import("@/lib/firebase/client")
      .then(({ getFirebaseAuth }) => {
        if (mine !== turn) return;
        let shown: string | null | undefined;
        stopAuth = getFirebaseAuth().onAuthStateChanged((user) => {
          clearTimeout(slow);
          const uid = user && !user.isAnonymous ? user.uid : null;
          if (uid === shown) return;
          shown = uid;
          turn += 1;
          if (uid) void readAccount(uid, turn);
          else show(pickFrom(null, []));
        });
      })
      .catch(() => {
        clearTimeout(slow);
        if (mine === turn) show({ state: "unread" });
      });
  }

  restart();
  const stopSession = onCookPilotSignedInChange(restart);
  // Another tab signed in or out: the flag above changed without telling us.
  const onStorage = () => {
    if (readCookPilotWasSignedIn() !== signedIn) restart();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    turn += 1;
    stopAuth?.();
    stopSession();
    window.removeEventListener("storage", onStorage);
  };
}
