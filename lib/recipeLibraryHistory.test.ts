import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrintProject, QueueItem, Recipe } from "@/types/recipe";

/* Your recipes is a history: every recipe the cook has brought in stays until
   they delete it from Your recipes itself. Taking a recipe out of a project,
   or deleting the project, must leave it there (Amelia, 2026-12-03, after both
   did take recipes with them).

   Runs the real save, delete and load against Firestore as an in-memory map,
   because the bug was in what those paths stored, not in how rows are drawn. */

type Asked = { path: string; size?: number; after?: string };
const store = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock("firebase/firestore", () => {
  const snap = (ref: string) => ({
    id: ref.split("/").pop(),
    exists: () => store.has(ref),
    data: () => store.get(ref),
  });
  return {
    doc: (_db: unknown, ...segments: string[]) => segments.join("/"),
    collection: (_db: unknown, ...segments: string[]) => segments.join("/"),
    query: (ref: string | Asked, ...parts: unknown[]) =>
      Object.assign({}, typeof ref === "string" ? { path: ref } : ref, ...parts.filter(Boolean)) as Asked,
    orderBy: () => null,
    limit: (size: number) => ({ size }),
    startAfter: (last: { id: string }) => ({ after: last.id }),
    where: () => null,
    runTransaction: async (
      _db: unknown,
      body: (transaction: {
        get: (ref: string) => Promise<ReturnType<typeof snap>>;
        set: (ref: string, data: Record<string, unknown>) => void;
        delete: (ref: string) => void;
      }) => Promise<unknown>,
    ) =>
      body({
        get: async (ref) => snap(ref),
        set: (ref, data) => void store.set(ref, JSON.parse(JSON.stringify(data))),
        delete: (ref) => void store.delete(ref),
      }),
    getDoc: async (ref: string) => snap(ref),
    getDocs: async (ref: string | Asked) => answer(ref),
    getDocsFromServer: async (ref: string | Asked) => answer(ref),
  };

  function answer(ref: string | Asked) {
    const { path, size, after } = typeof ref === "string" ? ({ path: ref } as Asked) : ref;
    const all = childrenOf(path).map(snap);
    const from = after ? all.findIndex(({ id }) => id === after) + 1 : 0;
    return { docs: all.slice(from, size ? from + size : undefined) };
  }
  function childrenOf(collectionPath: string): string[] {
    const depth = collectionPath.split("/").length + 1;
    return Array.from(store.keys()).filter(
      (key) => key.startsWith(`${collectionPath}/`) && key.split("/").length === depth,
    );
  }
});

vi.mock("@/lib/firebase/db", () => ({ getDb: () => ({}), restartFirestoreNetwork: () => undefined }));
vi.mock("@/lib/firebase/client", () => ({
  currentFirebaseAuth: () => ({ currentUser: { uid: "user-1", isAnonymous: false } }),
}));
vi.mock("firebase/storage", () => ({
  ref: (_storage: unknown, path: string) => path,
  listAll: async () => ({ items: [], prefixes: [] }),
  deleteObject: async () => undefined,
}));
vi.mock("@/lib/firebase/storage", () => ({ getFirebaseStorage: () => ({}) }));

import { deletePrintProject, duplicatePrintProject, loadPrintProject, savePrintProject } from "@/lib/printProjects";
import { buildLibraryRows, loadLibrary, loadLibraryRecipes } from "@/lib/recipeLibrary";

const UID = "user-1";

function recipe(title: string, extra: Partial<Recipe> = {}): Recipe {
  return {
    title,
    ingredients: [{ raw: `1 cup ${title.toLowerCase()}` }],
    instructions: [{ step: 1, text: `Make the ${title.toLowerCase()}.` }],
    ...extra,
  } as Recipe;
}

function item(id: string, r: Recipe, method: QueueItem["method"], extra: Partial<QueueItem> = {}): QueueItem {
  return { id, method, source: "", status: "ready", title: r.title, recipe: r, addedAt: 10, ...extra } as QueueItem;
}

function project(id: string, kind: PrintProject["kind"], items: QueueItem[], revision = 0): PrintProject {
  return {
    id,
    kind,
    revision,
    ownerUid: UID,
    title: id,
    sections: [{ id: "s", title: "", items }],
    settings: {} as PrintProject["settings"],
    createdAt: 1,
    updatedAt: 2,
  } as PrintProject;
}

async function yourRecipes(listedProjectIds: string[]): Promise<string[]> {
  const { docs, projects } = await loadLibrary(UID, listedProjectIds);
  return buildLibraryRows(docs, projects)
    .map((row) => row.title)
    .sort();
}

describe("Your recipes keeps every recipe after it leaves its project", () => {
  beforeEach(() => store.clear());

  it("keeps a recipe removed from a project, and every recipe of a deleted project", async () => {
    // Recipes that were never a parsed import, so nothing but the project ever
    // held them: typed by hand, picked from CookPilot, and a linked book copy.
    const typed = item("typed", recipe("Grandma's Shortbread"), "manual");
    const picked = item("picked", recipe("Lemon Chicken", { sourceUrl: "https://cookpilot.app/r/lemon" }), "cookpilot");
    const linked = item("linked", recipe("Apple Pie"), "manual", {
      link: { id: "link-1", rev: 1, base: {} } as unknown as QueueItem["link"],
    });
    const stays = item("stays", recipe("Tomato Soup"), "manual");

    // A deck of cards, saved; then one card removed and saved again.
    const deck = await savePrintProject(project("deck", "printProject", [typed, stays]));
    await savePrintProject(project("deck", "printProject", [stays], deck.revision));

    // A cookbook, saved, then deleted.
    await savePrintProject(project("book", "cookbook", [picked, linked]));
    await deletePrintProject(UID, "book");

    const everything = ["Apple Pie", "Grandma's Shortbread", "Lemon Chicken", "Tomato Soup"];
    // Saving keeps its recipes without holding the save, so give it a moment.
    await vi.waitFor(async () => expect(await yourRecipes(["deck"])).toEqual(everything));
  });
});

it("reads every kept recipe, past what the list used to stop at (2,000)", async () => {
  store.clear();
  for (let at = 0; at < 2300; at += 1) {
    const title = `Recipe ${at}`;
    store.set(`products/recipePrinter/users/${UID}/recipes/r${at}`, { title, method: "url", source: "", importedAt: at, recipe: recipe(title) });
  }
  const shownOnTheWay: number[] = [];
  const all = await loadLibraryRecipes(UID, undefined, (soFar) => shownOnTheWay.push(soFar.length));
  expect(new Set(all.map(({ id }) => id)).size).toBe(2300);
  expect(shownOnTheWay).toEqual([500, 1000, 1500, 2000]);
});

it("duplicates a project into a separate one: changing or deleting the copy leaves the first as it was", async () => {
  store.clear();
  const pie = item("pie", recipe("Apple Pie"), "manual", { link: { id: "link-1", rev: 1, base: {} } as unknown as QueueItem["link"] });
  const first = await savePrintProject(project("book", "cookbook", [pie]));
  const copy = await duplicatePrintProject(UID, "book");
  expect(copy.id).not.toBe("book");
  expect(copy.title).toBe("book (copy)");
  // Nothing offers one's edits to the other.
  expect(copy.sections[0]!.items[0]!.link).toBeUndefined();

  const edited = { ...copy, sections: [{ ...copy.sections[0]!, items: [item("pie", recipe("Pear Pie"), "manual")] }] };
  await savePrintProject(edited);
  const titles = async (id: string) => (await loadPrintProject(UID, id))?.sections.flatMap((section) => section.items.map((each) => each.recipe?.title));
  expect(await titles(copy.id)).toEqual(["Pear Pie"]);
  await deletePrintProject(UID, copy.id);
  expect(await titles("book")).toEqual(["Apple Pie"]);
  expect((await loadPrintProject(UID, "book"))?.revision).toBe(first.revision);
});
