"use client";

import type { PrintProject, QueueItem, Recipe } from "@/types/recipe";
import { importSearchText } from "@/lib/importSummary";
import { ingredientText } from "@/lib/ingredientText";
import { isBookPage } from "@/lib/bookPages";
import { copiesOfPickedRecipes } from "@/lib/savedRecipeCopies";
import { recipeToShare } from "@/lib/linkedRecipes";
import { projectListTitle } from "@/lib/projectLibrary";
import { uid as newId } from "@/lib/ids";

/**
 * Your recipes: every recipe a signed-in cook has brought in, wherever it went.
 *
 * It is a history: a recipe stays until the cook deletes it here, whatever
 * happens to the projects it was in. Two halves, merged when the list is drawn:
 * - Recipes in saved projects, read from the projects themselves, so an edit
 *   made in a project is what this list shows while the project has it.
 * - Kept copies, in the account's own `recipes` collection. Every parsed
 *   import is kept the moment it succeeds (`keepImportedRecipes`), and every
 *   recipe in a project is kept as the project saves, as it is deleted, and
 *   when this list loads (`keepProjectRecipes`). That is what keeps a recipe
 *   here once it leaves its project: removed from a deck, or the whole project
 *   deleted. Before 2026-12-03 only parsed imports were kept, so a recipe that
 *   was typed in, picked from CookPilot or Paprika, or edited in a project went
 *   from this list along with the project.
 *
 * A kept copy is the cook's original, and a project never writes over it
 * (Amelia, 2027-01-01). A project only adds the original when there is none;
 * what it says differently is kept beside it, as the edited copy
 * (`editedDocIdFor`), so an edit outlives its project and so does the original.
 * Only importing the page again, or removing the recipe here, changes one.
 *
 * One row per recipe. The same page imported twice, or an import that is also
 * in a project, is one row, showing the project's (edited) copy. Using a row
 * always makes a separate copy (lib/savedRecipeCopies), never a link.
 */

/** One read of the kept recipes. A collection can hold thousands. */
const LIBRARY_PAGE = 500;

export interface LibraryRecipeDoc {
  recipe: Recipe;
  title: string;
  method: string;
  source: string;
  sourceUrl?: string;
  importedAt: number;
  /** A row the cook removed from Your recipes that lives on in a project:
      the project keeps its copy, the list stops showing it. `rowKey` is the
      row's `key`. */
  hidden?: boolean;
  /** On a hidden marker, the row it hides. On a copy kept from a project, the
      key that project copy's row goes by, so a row removed while the project
      had it stays removed once the project is gone. */
  rowKey?: string;
}

export interface LibraryProjectRef {
  id: string;
  title: string;
  cookbook: boolean;
}

export interface LibraryRow {
  key: string;
  title: string;
  image?: string;
  sourceHost?: string;
  addedAt: number;
  /** When the recipe was last changed: its project's last save, or the import. */
  editedAt: number;
  projects: LibraryProjectRef[];
  searchText: string;
  /** The copy to show and to use. */
  recipe: Recipe;
  item: QueueItem;
  /** Where `recipe` came from when it is a project's copy. */
  project?: PrintProject;
  /** The kept imports behind this row (what Delete removes). */
  libraryDocIds: string[];
  /** The links (a book and its cards) any copy in this row shares through. */
  linkIds: string[];
}

export function libraryPath(uid: string) {
  return ["products", "recipePrinter", "users", uid, "recipes"] as const;
}

/** A page's address without what varies between visits to it. */
export function normalizeSourceUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return undefined;
    parsed.hash = "";
    Array.from(parsed.searchParams.keys()).forEach((key) => {
      if (/^(utm_|fbclid|gclid|mc_|ref$|igshid|si$)/i.test(key)) parsed.searchParams.delete(key);
    });
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "");
    const query = parsed.searchParams.toString();
    return `${host}${path}${query ? `?${query}` : ""}`;
  } catch {
    return undefined;
  }
}

function hostOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function titleKey(title: string | undefined): string {
  return (title ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** What makes two copies the same recipe: the page and the title (a roundup
    page holds several), or nothing when there is no page to go by. */
function sameRecipeKey(sourceUrl: string | undefined, title: string | undefined): string | undefined {
  const page = normalizeSourceUrl(sourceUrl);
  return page ? `${page}#${titleKey(title)}` : undefined;
}

function sourceUrlOf(item: Pick<QueueItem, "originalUrl">, recipe: Recipe): string | undefined {
  return recipe.sourceUrl || item.originalUrl || undefined;
}

/** Only images that will still load later: a `blob:` or `data:` photo dies with
    the page (or would bloat the document), and is left out. */
function lastingImage(image: string | undefined): string | undefined {
  return image && /^https:\/\//.test(image) ? image : undefined;
}

function hiddenDocIdFor(rowKey: string): string {
  return `h_${fnv1a(rowKey)}_${fnv1a(rowKey.split("").reverse().join(""))}`;
}

/** The same page imported again overwrites its row rather than adding one,
    and so does the same recipe kept again from a project. */
function libraryDocIdFor(item: QueueItem, recipe: Recipe): string {
  const key = sameRecipeKey(sourceUrlOf(item, recipe), recipe.title);
  if (key) return `u_${fnv1a(key)}_${fnv1a(key.split("").reverse().join(""))}`;
  // A book and its cards are one recipe: one kept copy between them.
  if (item.link?.id) return `l_${item.link.id.replace(/\//g, "_")}`;
  return `i_${item.id.replace(/\//g, "_")}`;
}

const EDITED = "~edited";

/** Where a project's own version of a kept recipe goes, beside the original.
    One per recipe: the last project to change it, as this list shows. */
function editedDocIdFor(originalId: string): string {
  return `${originalId}${EDITED}`;
}

/** The original an edited copy belongs to, or nothing for any other document. */
function originalIdOf(docId: string): string | undefined {
  return docId.endsWith(EDITED) ? docId.slice(0, -EDITED.length) : undefined;
}

/** The key a project copy's row goes by (see `buildLibraryRows`). */
function projectRowKey(project: PrintProject, item: QueueItem, recipe: Recipe): string {
  return (
    (item.link?.id && `link_${item.link.id}`) ||
    sameRecipeKey(sourceUrlOf(item, recipe), recipe.title) ||
    `p_${project.id}_${item.id}`
  );
}

async function signedInUid(): Promise<string | null> {
  const { currentFirebaseAuth } = await import("@/lib/firebase/client");
  const user = currentFirebaseAuth()?.currentUser;
  return user && !user.isAnonymous ? user.uid : null;
}

/** An import as Your recipes keeps it. */
function importedEntry(item: QueueItem, now: number): LibraryRecipeDoc {
  const recipe = item.recipe!;
  return {
    recipe: { ...recipe, image: lastingImage(recipe.image) },
    title: recipe.title || item.title || "Untitled recipe",
    method: item.method,
    source: item.source ?? "",
    sourceUrl: sourceUrlOf(item, recipe),
    importedAt: now,
  };
}

/**
 * Keeps successful imports: in Your recipes for a signed-in cook, on this
 * browser for a signed-out one (lib/localRecipeHistory). Fire and forget: a failure
 * here never touches the import, and the recipe is still in the open project.
 */
export async function keepImportedRecipes(items: QueueItem[]): Promise<void> {
  try {
    const ready = items.filter((item) => item.recipe && !isBookPage(item));
    if (ready.length === 0) return;
    const uid = await signedInUid();
    if (!uid) {
      // Signed out: kept on this browser, to move into Your recipes on
      // sign-in (lib/localRecipeHistory).
      const { rememberLocally } = await import("@/lib/localRecipeHistory");
      const now = Date.now();
      rememberLocally(ready.map((item) => ({ id: libraryDocIdFor(item, item.recipe!), ...importedEntry(item, now) })));
      return;
    }
    const [{ doc, runTransaction }, { getDb }, { stripUndefined }] = await Promise.all([
      import("firebase/firestore"),
      import("@/lib/firebase/db"),
      import("@/lib/firebase/stripUndefined"),
    ]);
    const db = getDb();
    const now = Date.now();
    const written: string[] = [];
    // A transaction, like every other save here (lib/printProjects): it
    // commits in one request, where a batch opens Firestore's streaming write
    // channel and leaves it open, which WebKit reports as an error when the
    // page moves on (and would hold Safari's print() while it lasts).
    await runTransaction(db, async (transaction) => {
      for (const item of ready) {
        const recipe = item.recipe!;
        const entry = importedEntry(item, now);
        const id = libraryDocIdFor(item, recipe);
        transaction.set(doc(db, ...libraryPath(uid), id), stripUndefined(entry));
        // A fresh reading was asked for, so it is what shows. A project that
        // still says otherwise keeps its version again as it saves.
        transaction.delete(doc(db, ...libraryPath(uid), editedDocIdFor(id)));
        written.push(id);
        // Importing a page again brings back a row that was removed from the list.
        const page = sameRecipeKey(entry.sourceUrl, recipe.title);
        if (page) transaction.delete(doc(db, ...libraryPath(uid), hiddenDocIdFor(page)));
      }
    });
    // So the project's version is looked at again on its next save.
    forgetKept(uid, written);
  } catch (error) {
    console.warn("RecipePrinter: could not keep an import in Your recipes", error);
  }
}

type KeptDoc = LibraryRecipeDoc & { id: string };

/** Keys in a fixed order, so the same recipe always prints the same. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** What a project's copy says, as Firestore stores it (undefined fields gone),
    leaving out when it was added, and which project says it: the same copy
    looked at again changes nothing. Hashed together: this stays in the browser
    after signing out, where nothing may name a cook's project. */
function keptFingerprint({ entry, projectId }: ProjectCopy): string {
  const stored = JSON.parse(JSON.stringify(entry)) as Partial<KeptDoc>;
  delete stored.importedAt;
  delete stored.id;
  return fnv1a(`${stableJson(stored)}.${projectId}`);
}

/** Whether two copies are the same recipe, word for word and photo for photo.
    How they came to be kept (and under what name) isn't part of it. */
function sameRecipe(a: Recipe, b: Recipe): boolean {
  return stableJson(JSON.parse(JSON.stringify(a))) === stableJson(JSON.parse(JSON.stringify(b)));
}

type ProjectCopy = { id: string; entry: LibraryRecipeDoc; projectId: string };

/**
 * What keeping a project's copy changes, given what is kept now. The one rule,
 * for the write and for the list that shows it before the write lands:
 * - Nothing kept yet: this is the original.
 * - It says something else: kept beside the original, never over it.
 * - It says what the original says: nothing to add, and this project's own
 *   earlier edit goes (it was undone). Another project's edit stays.
 */
function keepBeside(
  copy: ProjectCopy,
  original: LibraryRecipeDoc | undefined,
  edited: LibraryRecipeDoc | undefined,
): { original?: LibraryRecipeDoc; edited?: LibraryRecipeDoc | null } {
  if (!original?.recipe || original.hidden) return { original: copy.entry, ...(edited ? { edited: null } : {}) };
  const mine = `edited_${copy.projectId}`;
  if (sameRecipe(original.recipe, copy.entry.recipe)) return edited?.rowKey === mine ? { edited: null } : {};
  if (edited?.recipe && sameRecipe(edited.recipe, copy.entry.recipe)) return {};
  // A moment after the original, so the two are always read together.
  return { edited: { ...copy.entry, importedAt: original.importedAt + 1, rowKey: mine } };
}

/**
 * What this device last kept for each copy, so a project's autosave looks up
 * only the recipes that changed. In memory, and in localStorage so a reload
 * doesn't rewrite a whole cookbook. Never the record itself: losing it only
 * costs a rewrite.
 */
const keptOnThisDevice = new Map<string, Map<string, string>>();

function keptCache(uid: string): Map<string, string> {
  let cache = keptOnThisDevice.get(uid);
  if (cache) return cache;
  cache = new Map();
  try {
    const raw = globalThis.localStorage?.getItem(`rp-library-kept:${uid}`);
    if (raw) Object.entries(JSON.parse(raw) as Record<string, string>).forEach(([id, print]) => cache!.set(id, print));
  } catch {
    // Unreadable is the same as empty.
  }
  keptOnThisDevice.set(uid, cache);
  return cache;
}

function storeKeptCache(uid: string): void {
  try {
    globalThis.localStorage?.setItem(`rp-library-kept:${uid}`, JSON.stringify(Object.fromEntries(keptCache(uid))));
  } catch {
    // Full or blocked: the next session rewrites, nothing is lost.
  }
}

function forgetKept(uid: string, ids: string[]): void {
  const cache = keptCache(uid);
  ids.forEach((id) => cache.delete(id));
  storeKeptCache(uid);
}

/** Every recipe in a project, as the copy Your recipes keeps of it. */
function keptCopiesOf(project: PrintProject): ProjectCopy[] {
  const ownPhotosOnly = Boolean(project.settings?.cookbookMode && project.settings?.ownPhotosOnly);
  const copies: ProjectCopy[] = [];
  for (const section of project.sections ?? []) {
    for (const item of section.items ?? []) {
      if (!item.recipe || item.status !== "ready" || isBookPage(item)) continue;
      // As the project shows it: its photo choice applied, like a pick.
      const recipe = recipeToShare(item.recipe, project.itemPlacements?.[item.id], ownPhotosOnly);
      copies.push({
        id: libraryDocIdFor(item, recipe),
        projectId: project.id,
        entry: {
          recipe: { ...recipe, image: lastingImage(recipe.image) },
          title: recipe.title || item.title || "Untitled recipe",
          method: item.method,
          source: item.source ?? "",
          sourceUrl: sourceUrlOf(item, recipe),
          importedAt: Math.round(item.addedAt || project.createdAt || Date.now()),
          rowKey: projectRowKey(project, item, recipe),
        },
      });
    }
  }
  return copies;
}

/** One keep at a time, so two saves never race over what is already kept. */
let keeping: Promise<unknown> = Promise.resolve();

/** Firestore takes 500 writes a commit; recipes are big, so far fewer. */
const KEEP_CHUNK = 50;

/**
 * Keeps a copy of every recipe in these projects in Your recipes, so the
 * recipes outlive the projects. Called on every project save, before a
 * project is deleted, and when Your recipes loads (which also catches recipes
 * saved before this existed).
 *
 * Never over a recipe already kept (`keepBeside`), and looks up only copies
 * that changed: `existing` is what the account already holds, when the caller
 * has read it, and this device remembers the rest. Never throws: a recipe that
 * fails to keep is still in its project, and is kept on the next save.
 */
export function keepProjectRecipes(
  projects: Array<PrintProject | null | undefined>,
  options: { uid?: string; existing?: KeptDoc[] } = {},
): Promise<void> {
  const run = keeping.then(async (): Promise<void> => {
    try {
      const owned = projects.filter((project): project is PrintProject => Boolean(project));
      if (owned.length === 0) return;
      const uid = options.uid ?? (await signedInUid());
      if (!uid) return;
      const cache = keptCache(uid);
      const wanted = projectCopiesFor(uid, owned, options.existing ?? []);
      const held = options.existing && new Map(options.existing.map((entry) => [entry.id, entry]));
      const toWrite = wanted.filter((copy) =>
        held
          ? Object.keys(keepBeside(copy, held.get(copy.id), held.get(editedDocIdFor(copy.id)))).length > 0
          : cache.get(copy.id) !== keptFingerprint(copy),
      );
      if (toWrite.length > 0) {
        const [{ doc, runTransaction }, { getDb }, { stripUndefined }] = await Promise.all([
          import("firebase/firestore"),
          import("@/lib/firebase/db"),
          import("@/lib/firebase/stripUndefined"),
        ]);
        const db = getDb();
        for (let index = 0; index < toWrite.length; index += KEEP_CHUNK) {
          const chunk = toWrite.slice(index, index + KEEP_CHUNK);
          // A transaction, not a batch: see `keepImportedRecipes`.
          await runTransaction(db, async (transaction) => {
            // Read here, not trusted from the page: another device may have
            // kept one since, and that one is not ours to write over.
            const at = (id: string) => doc(db, ...libraryPath(uid), id);
            const now = await Promise.all(
              chunk.flatMap(({ id }) => [transaction.get(at(id)), transaction.get(at(editedDocIdFor(id)))]),
            );
            const stored = (index: number) =>
              now[index]!.exists() ? (now[index]!.data() as unknown as LibraryRecipeDoc) : undefined;
            chunk.forEach((copy, index) => {
              const { original, edited } = keepBeside(copy, stored(index * 2), stored(index * 2 + 1));
              if (original) transaction.set(at(copy.id), stripUndefined(original));
              if (edited) transaction.set(at(editedDocIdFor(copy.id)), stripUndefined(edited));
              else if (edited === null) transaction.delete(at(editedDocIdFor(copy.id)));
            });
          });
          chunk.forEach((copy) => cache.set(copy.id, keptFingerprint(copy)));
          storeKeptCache(uid);
        }
      }
    } catch (error) {
      console.warn("RecipePrinter: could not keep a project's recipes in Your recipes", error);
    }
  });
  keeping = run;
  return run;
}

/**
 * Keeps a project's recipes before it is deleted. Waits for the project's
 * recipes to arrive only for a signed-in owner, so a delete never hangs on a
 * read it has no use for.
 */
export async function keepRecipesOfDeletedProject(
  ownerUid: string,
  project: Promise<PrintProject | null>,
): Promise<void> {
  const uid = await signedInUid().catch(() => null);
  if (!uid || uid !== ownerUid) return;
  const leaving = await project.catch(() => null);
  if (!leaving) return;
  // Looked up again whatever this device remembers: after this there is no
  // next save to keep them on.
  forgetKept(uid, keptCopiesOf(leaving).map(({ id }) => id));
  await keepProjectRecipes([leaving], { uid });
}

/**
 * The kept recipes, newest first: all of them, or the newest `most`. Read a page
 * at a time (`onPage` hears the newest as soon as they are here). It stopped at
 * 2,000 until 2027-01-01: past that, a recipe wasn't listed, and the marker that
 * keeps a deleted one deleted could go unread, which brought the recipe back.
 */
export async function loadLibraryRecipes(
  uid: string,
  most = Infinity,
  onPage?: (soFar: KeptDoc[]) => void,
): Promise<KeptDoc[]> {
  const [{ collection, getDocsFromServer, limit, orderBy, query, startAfter }, { getDb }] = await Promise.all([
    import("firebase/firestore"),
    import("@/lib/firebase/db"),
  ]);
  const newestFirst = query(collection(getDb(), ...libraryPath(uid)), orderBy("importedAt", "desc"));
  const found: KeptDoc[] = [];
  for (let after: unknown = null; ; ) {
    const size = Math.min(LIBRARY_PAGE, most - found.length);
    const { docs } = await getDocsFromServer(
      after ? query(newestFirst, startAfter(after), limit(size)) : query(newestFirst, limit(size)),
    );
    docs.forEach((entry) => found.push({ id: entry.id, ...(entry.data() as LibraryRecipeDoc) }));
    if (docs.length < size || found.length >= most) return found;
    onPage?.([...found]);
    after = docs[docs.length - 1];
  }
}

/**
 * Takes rows out of Your recipes (a recipe that imported wrong, say). A kept
 * import is deleted. A recipe that is also in a project stays in the project,
 * which is the cook's to edit there; the list just stops showing it. Answers
 * the documents as they now stand, for the page to show without a re-read.
 */
export async function removeLibraryRows(
  uid: string,
  rows: LibraryRow[],
): Promise<{ deletedIds: string[]; hidden: Array<LibraryRecipeDoc & { id: string }> }> {
  const [{ doc, runTransaction }, { getDb }] = await Promise.all([
    import("firebase/firestore"),
    import("@/lib/firebase/db"),
  ]);
  const db = getDb();
  const deletedIds: string[] = [];
  const hidden: Array<LibraryRecipeDoc & { id: string }> = [];
  const now = Date.now();
  // A transaction, not a batch: see `keepImportedRecipes`.
  await runTransaction(db, async (transaction) => {
    deletedIds.length = 0;
    hidden.length = 0;
    for (const row of rows) {
      for (const id of row.libraryDocIds) {
        transaction.delete(doc(db, ...libraryPath(uid), id));
        deletedIds.push(id);
      }
      if (row.projects.length > 0) {
        const marker = {
          id: hiddenDocIdFor(row.key),
          hidden: true,
          rowKey: row.key,
          title: row.title,
          recipe: {} as Recipe,
          method: "hidden",
          source: "",
          importedAt: now,
        };
        const { id, ...data } = marker;
        transaction.set(doc(db, ...libraryPath(uid), id), data);
        hidden.push(marker);
      }
    }
  });
  forgetKept(uid, deletedIds);
  return { deletedIds, hidden };
}

function searchTextOf(recipe: Recipe, ...extra: Array<string | undefined>): string {
  return importSearchText(
    recipe.title,
    recipe.sourceName,
    hostOf(recipe.sourceUrl),
    ...extra,
    ...(recipe.tags ?? []),
    ...(recipe.ingredients ?? []).map(ingredientText),
  );
}

/** A title as a cook would read it: case, spacing, punctuation and accents
    aside ("Lemon  Chicken!" is "lemon chicken"). */
function looseTitleKey(title: string | undefined): string {
  return (title ?? "")
    .replace(/&amp;/gi, "&")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s!-/:-@[-`{-~\u00a0-\u00bf\u2000-\u206f\u3000-\u303f]+/g, " ")
    .trim();
}

/** The words of a recipe, for telling copies apart when there is no page to go
    by (a photo or pasted recipe). Nothing to compare when it has no
    ingredients or steps. */
function contentKey(recipe: Recipe): string | undefined {
  const lines = [
    ...(recipe.ingredients ?? []).map(ingredientText),
    ...(recipe.instructions ?? []).map((step) => step?.text ?? ""),
  ]
    .map(looseTitleKey)
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  const text = [looseTitleKey(recipe.title), ...lines].join("|");
  return `c_${fnv1a(text)}_${fnv1a(text.split("").reverse().join(""))}`;
}

/**
 * Every name one copy of a recipe goes by. Two copies sharing any of them are
 * the same recipe. Picks from Your recipes make separate copies with nothing
 * tying them to where they came from, so a recipe is known by its link (a
 * book and its cards), its page (each address it was read from, with its
 * title, as a roundup page holds several) and its words (a photo or pasted
 * recipe, or a copy that lost its page).
 */
function matchKeysOf(recipe: Recipe, urls: Array<string | undefined>, linkId?: string): string[] {
  const keys: string[] = [];
  if (linkId) keys.push(`link_${linkId}`);
  for (const url of urls) {
    const page = normalizeSourceUrl(url);
    if (page) keys.push(`m_${page}#${looseTitleKey(recipe.title)}`);
  }
  const words = contentKey(recipe);
  if (words) keys.push(words);
  return keys;
}

interface LibraryCopy {
  /** The row's key when this copy is the one shown: kept as it always was,
      since removed rows are remembered by it. */
  key: string;
  /** Every other key this copy's row was ever given, for removed rows. */
  aliases: string[];
  match: string[];
  project?: PrintProject;
  ref?: LibraryProjectRef;
  item: QueueItem;
  recipe: Recipe;
  doc?: LibraryRecipeDoc & { id: string };
}

/**
 * One row per recipe, from the kept imports and the saved projects, and the
 * one rule both "Your recipes" lists use (/projects, and the Add recipes
 * picker, which passes no imports). A project copy wins over the import it
 * started as (it may have been edited), and the most recently saved project
 * wins among projects.
 */
export function buildLibraryRows(
  docs: Array<LibraryRecipeDoc & { id: string }>,
  projects: PrintProject[],
): LibraryRow[] {
  const hiddenKeys = new Set(docs.flatMap((entry) => (entry.hidden && entry.rowKey ? [entry.rowKey] : [])));
  const newestFirst = [...projects].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const copies: LibraryCopy[] = [];

  for (const project of newestFirst) {
    const ref: LibraryProjectRef = {
      id: project.id,
      title: projectListTitle(project),
      cookbook: project.kind !== "printProject",
    };
    for (const section of project.sections ?? []) {
      for (const item of section.items ?? []) {
        if (!item.recipe || item.status !== "ready" || isBookPage(item)) continue;
        const recipe = item.recipe;
        const linkKey = item.link?.id ? `link_${item.link.id}` : undefined;
        const pageKey = sameRecipeKey(sourceUrlOf(item, recipe), recipe.title);
        const ownKey = `p_${project.id}_${item.id}`;
        copies.push({
          key: linkKey || pageKey || ownKey,
          aliases: [linkKey, pageKey, ownKey].filter((key): key is string => Boolean(key)),
          match: matchKeysOf(recipe, [recipe.sourceUrl, item.originalUrl], item.link?.id),
          project,
          ref,
          item,
          recipe,
        });
      }
    }
  }

  // An edited copy before its original: where both are one row, it is what the
  // cook last saw.
  const keptDocs = [...docs].sort((a, b) => Number(!originalIdOf(a.id)) - Number(!originalIdOf(b.id)));
  for (const entry of keptDocs) {
    if (!entry.recipe || entry.hidden) continue;
    const pageKey = sameRecipeKey(entry.sourceUrl, entry.recipe.title);
    const ownKey = `d_${entry.id}`;
    copies.push({
      key: pageKey ?? ownKey,
      aliases: [pageKey, ownKey, entry.rowKey].filter((key): key is string => Boolean(key)),
      match: matchKeysOf(entry.recipe, [entry.sourceUrl, entry.recipe.sourceUrl]),
      item: {
        id: entry.id,
        method: entry.method as QueueItem["method"],
        source: entry.source,
        originalUrl: entry.sourceUrl,
        status: "ready",
        title: entry.title,
        recipe: entry.recipe,
        addedAt: entry.importedAt,
      },
      recipe: entry.recipe,
      doc: entry,
    });
  }

  // Copies that share any key are one recipe, even through a third copy (a
  // picked copy with the page, and another of it without).
  const parent = copies.map((_, index) => index);
  const find = (index: number): number => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };
  const firstWithKey = new Map<string, number>();
  copies.forEach((copy, index) => {
    for (const key of copy.match) {
      const other = firstWithKey.get(key);
      if (other === undefined) firstWithKey.set(key, index);
      else {
        const [a, b] = [find(other), find(index)];
        // The earlier copy leads: projects come first, newest first.
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
  });

  // An original whose words match nothing else is the row its edit is on. One
  // that matches a project still saying the same is that project's recipe.
  const sizes = new Map<number, number>();
  copies.forEach((_, index) => sizes.set(find(index), (sizes.get(find(index)) ?? 0) + 1));
  const editOf = new Map<string, number>();
  copies.forEach((copy, index) => {
    const original = copy.doc && originalIdOf(copy.doc.id);
    if (original) editOf.set(original, index);
  });
  copies.forEach((copy, index) => {
    const edit = copy.doc ? editOf.get(copy.doc.id) : undefined;
    if (edit !== undefined && sizes.get(find(index)) === 1) parent[find(index)] = find(edit);
  });

  const groups = new Map<number, LibraryCopy[]>();
  copies.forEach((copy, index) => {
    const root = find(index);
    const group = groups.get(root);
    if (group) group.push(copy);
    else groups.set(root, [copy]);
  });

  const rows: LibraryRow[] = [];
  groups.forEach((group) => {
    if (group.some((copy) => copy.aliases.some((key) => hiddenKeys.has(key)))) return;
    const shown = group[0];
    const projectRefs: LibraryProjectRef[] = [];
    const libraryDocIds: string[] = [];
    let addedAt = Infinity;
    for (const copy of group) {
      if (copy.ref && !projectRefs.some((ref) => ref.id === copy.ref!.id)) projectRefs.push(copy.ref);
      if (copy.doc && !libraryDocIds.includes(copy.doc.id)) libraryDocIds.push(copy.doc.id);
      const added = copy.doc ? copy.doc.importedAt : copy.item.addedAt || copy.project?.createdAt;
      if (added) addedAt = Math.min(addedAt, added);
    }
    const editedAt = shown.project
      ? shown.project.updatedAt || shown.item.addedAt || 0
      : shown.doc?.importedAt || 0;
    const sourceHost = hostOf(shown.doc ? shown.doc.sourceUrl : sourceUrlOf(shown.item, shown.recipe));
    rows.push({
      key: shown.key,
      title: shown.doc ? shown.doc.title : shown.recipe.title || shown.item.title || "Untitled recipe",
      image: shown.recipe.image || undefined,
      sourceHost,
      addedAt: Number.isFinite(addedAt) ? addedAt : editedAt,
      editedAt,
      projects: projectRefs,
      searchText: searchTextOf(shown.recipe, sourceHost, ...projectRefs.map((ref) => ref.title)),
      recipe: shown.recipe,
      item: shown.item,
      project: shown.project,
      libraryDocIds,
      linkIds: Array.from(new Set(group.flatMap((copy) => (copy.item.link?.id ? [copy.item.link.id] : [])))),
    });
  });
  return rows;
}

/** The rows that match a search, newest first. */
export function visibleLibraryRows(rows: LibraryRow[], query: string): LibraryRow[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows
    .filter((row) => terms.every((term) => row.searchText.includes(term)))
    .sort((a, b) => b.addedAt - a.addedAt || a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }));
}

/** Separate copies of the chosen rows, ready to open in a new project. */
export function copiesOfLibraryRows(rows: LibraryRow[]): QueueItem[] {
  return rows.map((row) => {
    if (row.project) return copiesOfPickedRecipes([{ project: row.project, item: row.item }])[0];
    return {
      id: newId(),
      method: row.item.method,
      source: row.item.source,
      originalUrl: row.item.originalUrl,
      status: "ready",
      title: row.title,
      recipe: { ...row.recipe },
      addedAt: Date.now(),
    };
  });
}

/** Releases from here on keep every project's recipes as it saves. A project
    last saved before may hold some that were never kept on their own. */
const PROJECTS_KEPT_SINCE = Date.UTC(2026, 11, 7);
/** The most the home page reads: kept recipes, and older projects. */
const NEWEST_KEPT = 60;
const OLDER_PROJECTS = 12;

/**
 * The newest saved recipes, for a page that only says how many there are and
 * shows a few (the home page), at a fraction of `loadLibrary`'s reads. `more`:
 * there are, or may be, others. Writes nothing.
 */
export async function loadNewestLibraryRows(
  uid: string,
  projects: ReadonlyArray<{ id: string; updatedAt: number }>,
): Promise<{ rows: LibraryRow[]; more: boolean }> {
  const docs = await loadLibraryRecipes(uid, NEWEST_KEPT + 1);
  const older = projects.filter((project) => !(project.updatedAt >= PROJECTS_KEPT_SINCE));
  let loaded: PrintProject[] = [];
  if (older.length > 0 && docs.length <= NEWEST_KEPT) {
    const { loadPrintProject } = await import("@/lib/printProjects");
    const read = await Promise.all(older.slice(0, OLDER_PROJECTS).map(({ id }) => loadPrintProject(uid, id)));
    loaded = read.filter((project): project is PrintProject => Boolean(project));
  }
  return {
    rows: visibleLibraryRows(buildLibraryRows(docs, loaded), ""),
    more: docs.length > NEWEST_KEPT || older.length > OLDER_PROJECTS,
  };
}

/** These projects' copies to keep, one for each recipe (the first project
    listed wins), leaving out recipes the cook took off the list. */
function projectCopiesFor(uid: string, projects: PrintProject[], existing: KeptDoc[]): ProjectCopy[] {
  const hiddenKeys = new Set(existing.flatMap((entry) => (entry.hidden && entry.rowKey ? [entry.rowKey] : [])));
  const copies = new Map<string, ProjectCopy>();
  for (const project of projects) {
    if (project.ownerUid && project.ownerUid !== uid) continue;
    for (const copy of keptCopiesOf(project)) {
      if ((copy.entry.rowKey && hiddenKeys.has(copy.entry.rowKey)) || copies.has(copy.id)) continue;
      copies.set(copy.id, copy);
    }
  }
  return Array.from(copies.values());
}

/**
 * Every saved project in full, a few at a time, plus the kept copies.
 * `onProgress` hears what has arrived so far: first the newest kept recipes,
 * which for nearly everyone is the whole list, then more after each few
 * projects, so nobody waits for two big cookbooks to see their recipes.
 */
export async function loadLibrary(
  uid: string,
  projectIds: string[],
  onProgress?: (part: { docs: Array<LibraryRecipeDoc & { id: string }>; projects: PrintProject[] }) => void,
): Promise<{ docs: Array<LibraryRecipeDoc & { id: string }>; projects: PrintProject[] }> {
  const { loadPrintProject } = await import("@/lib/printProjects");
  const projects: PrintProject[] = [];
  // Kept imports are the newer half: until firestore.rules carries the
  // recipes/{id} match, reading them is refused, and the projects' recipes
  // should still show. Any other failure is still a failure to load.
  const docsPromise = loadLibraryRecipes(uid, Infinity, (docs) => onProgress?.({ docs, projects: [] })).catch(
    (error: { code?: string }) => {
      if (error?.code === "permission-denied") return [];
      throw error;
    },
  );
  const firstDocs = docsPromise.then((docs) => onProgress?.({ docs, projects: [] }));
  // Its failure is the awaited read's to tell.
  firstDocs.catch(() => undefined);
  let index = 0;
  do {
    const batch = await Promise.all(
      projectIds.slice(index, index + 4).map((id) => loadPrintProject(uid, id).catch(() => null)),
    );
    batch.forEach((project) => project && projects.push(project));
    index += 4;
    onProgress?.(withKeptCopies(uid, await docsPromise, [...projects]));
  } while (index < projectIds.length);
  const docs = await docsPromise;
  // Every project recipe kept, including ones saved before projects kept
  // them. Not awaited: the list shows the copies now, so a project deleted on
  // this page leaves its recipes listed, and the writes finish behind it.
  void keepProjectRecipes(projects, { uid, existing: docs });
  return withKeptCopies(uid, docs, projects);
}

/** The kept docs as they will stand once these projects' copies are kept. */
function withKeptCopies(
  uid: string,
  docs: KeptDoc[],
  projects: PrintProject[],
): { docs: Array<LibraryRecipeDoc & { id: string }>; projects: PrintProject[] } {
  const held = new Map(docs.map((entry) => [entry.id, entry]));
  for (const copy of projectCopiesFor(uid, projects, docs)) {
    const editedId = editedDocIdFor(copy.id);
    const { original, edited } = keepBeside(copy, held.get(copy.id), held.get(editedId));
    if (original) held.set(copy.id, { id: copy.id, ...original });
    if (edited) held.set(editedId, { id: editedId, ...edited });
    else if (edited === null) held.delete(editedId);
  }
  return { docs: Array.from(held.values()), projects };
}
