import { onCookPilotSignedInChange, readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import { loadLocalProject, loadLocalProjects, shelfOwner } from "@/lib/localProjects";
import { readLocalHistory } from "@/lib/localRecipeHistory";
import { loadPrintProject, loadPrintProjectSummaries, summarizePrintProject } from "@/lib/printProjects";
import { buildLibraryRows, loadNewestLibraryRows, visibleLibraryRows, type LibraryRow } from "@/lib/recipeLibrary";
import { localStore } from "@/lib/storage";
import { mayUse } from "@/lib/workOwner";
import type { PrintProject, PrintProjectSummary } from "@/types/recipe";

/**
 * What the home page shows a cook who has been here before (Amelia,
 * 2027-01-01): their latest recipe cards under Print recipes, their latest
 * cookbooks under Make a cookbook, and there, with no cookbook yet, the recipes
 * we keep for them and a way to make one. Nothing at all when there is too
 * little to show.
 *
 * Signed out it reads this browser; signed in, the account. Keeps nothing of
 * its own. Firebase loads only for a browser that was signed in, so a new
 * visitor's home page still never asks for it.
 */

/** One row of tiles. */
export const MOST_PROJECTS = 4;

/** Fewer saved recipes than this aren't a collection yet. */
export const ENOUGH_RECIPES = 3;

/**
 * When copies in the browser began to say whose they were (PR 780). An older
 * one with no owner could have been an account's, so it is never named.
 */
export const OWNERS_RECORDED_AT = Date.UTC(2026, 11, 31, 3);

/** An account read slower than this stops holding a place on the page; the card
    still shows when it arrives. */
const SLOW_READ_MS = 10_000;

export type SavedWork =
  /** Nothing to show: too little saved, or the account couldn't be read. */
  | { state: "none" }
  /** There may be something; not known yet. */
  | { state: "waiting" }
  | {
      state: "ready";
      cards: PrintProjectSummary[];
      cookbooks: PrintProjectSummary[];
      /** The recipes we keep, or null for too few. Asked for only where they
          would show, since an account's take a read of their own. */
      recipes: () => Promise<SavedRecipes | null>;
      /** One of them in full, for a tile with no photo to show. A read of its
          own, so only ever asked for by one. */
      inFull: (project: { id: string }) => Promise<PrintProject | null>;
      signedIn: boolean;
    };

/** `more`: there may be more than `count`. */
export type SavedRecipes = { count: number; more: boolean; photos: string[] };

type ShelfEntry = PrintProjectSummary & { heldByAccount?: boolean };

const editedAt = (project: PrintProjectSummary) => Number(project.updatedAt ?? project.createdAt ?? 0);

/** The cookbooks and the recipe cards `uid` (null signed out) edited last, newest
    first. One with no recipes in it yet doesn't count. */
export function latestProjects({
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
}): { cards: PrintProjectSummary[]; cookbooks: PrintProjectSummary[] } {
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
  const latest = (cards: boolean) =>
    candidates
      .filter((project) => (project.kind === "printProject") === cards && project.recipeCount > 0)
      .sort((a, b) => editedAt(b) - editedAt(a))
      .slice(0, MOST_PROJECTS);
  return { cards: latest(true), cookbooks: latest(false) };
}

function projectsFor(uid: string | null, account: readonly PrintProjectSummary[]) {
  const shelf = loadLocalProjects(uid).map((entry) => ({
    ...summarizePrintProject(entry),
    heldByAccount: entry.heldByAccount,
  }));
  return latestProjects({ uid, shelf, account, ownerOf: (entry) => shelfOwner(entry as unknown as PrintProject) });
}

function enough(rows: readonly LibraryRow[], more: boolean): SavedRecipes | null {
  if (rows.length < ENOUGH_RECIPES) return null;
  const photos = rows.flatMap(({ image }) => (image && /^https?:|^\//.test(image) ? [image] : []));
  return { count: rows.length, more, photos };
}

function inThisBrowser(): SavedWork {
  return {
    state: "ready",
    ...projectsFor(null, []),
    recipes: async () => enough(visibleLibraryRows(buildLibraryRows(readLocalHistory(), []), ""), false),
    inFull: async ({ id }) => loadLocalProject(id, null),
    signedIn: false,
  };
}

async function inAccount(uid: string): Promise<SavedWork> {
  const projects = await loadPrintProjectSummaries(uid);
  return {
    state: "ready",
    ...projectsFor(uid, projects),
    recipes: async () => {
      const { rows, more } = await loadNewestLibraryRows(uid, projects);
      return enough(rows, more);
    },
    inFull: async ({ id }) => loadLocalProject(id, uid) ?? loadPrintProject(uid, id),
    signedIn: true,
  };
}

/**
 * Tells `show` what to offer, now and whenever who is signed in changes, here
 * or in another tab. Nothing of an account's stays up once it has signed out.
 */
export function watchSavedWork(show: (work: SavedWork) => void): () => void {
  /** Raised by every restart, so an answer for whoever was here before is dropped. */
  let turn = 0;
  let stopAuth: (() => void) | null = null;
  let signedIn = false;

  async function readAccount(uid: string, mine: number) {
    show({ state: "waiting" });
    const slow = setTimeout(() => mine === turn && show({ state: "none" }), SLOW_READ_MS);
    const answer = await inAccount(uid).catch((): SavedWork => ({ state: "none" }));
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
      show(inThisBrowser());
      return;
    }
    show({ state: "waiting" });
    // Firebase itself can fail to arrive or to answer, and that wait ends too.
    const slow = setTimeout(() => mine === turn && show({ state: "none" }), SLOW_READ_MS);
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
          else show(inThisBrowser());
        });
      })
      .catch(() => {
        clearTimeout(slow);
        if (mine === turn) show({ state: "none" });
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
