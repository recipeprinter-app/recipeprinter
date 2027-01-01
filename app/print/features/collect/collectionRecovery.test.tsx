// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as firestore from "firebase/firestore";
import { useCollect } from "@/app/print/features/collect";
import type { CollectRecipesEntry } from "@/components/import/CollectRecipesContext";
import { getDb } from "@/lib/firebase/db";
import type { QueueItem } from "@/types/recipe";

/* The organizer's side when something goes wrong: useCollect, its inbox and its
   dialog are real. Behind them are a Firestore that can be offline, refuse or
   change under them, and a book that is saved only when a test says so. */

type Doc = Record<string, unknown>;
type Snap = { exists: () => boolean; id: string; data: () => Doc; metadata: { fromCache: boolean } };
interface Listener {
  path: string;
  next: (snap: unknown) => void;
  error: (error: Error) => void;
}
const listeners = new Set<Listener>();
const cloud = {
  docs: new Map<string, Doc>(),
  /** What a path's listener gets instead of its documents. */
  outage: null as null | { mode: "offline" | "refused"; only?: RegExp },
  update: null as null | (() => Promise<void>),
};

function answer(listener: Listener) {
  const { path, next, error } = listener;
  const out = cloud.outage && (cloud.outage.only?.test(path) ?? true) ? cloud.outage.mode : null;
  if (out === "refused") {
    // A listener that errors is over.
    listeners.delete(listener);
    error(new Error("permission-denied"));
    return;
  }
  // Offline, the SDK answers from an empty cache: nothing there, fromCache.
  const metadata = { fromCache: out === "offline" };
  const docOf = (at: string): Snap => {
    const data = out ? undefined : cloud.docs.get(at);
    return { exists: () => data !== undefined, id: at.split("/").pop()!, data: () => ({ ...data }), metadata };
  };
  if (path.split("/").length % 2 === 0) next(docOf(path));
  else {
    const inside = out ? [] : [...cloud.docs.keys()].filter((at) => at.startsWith(`${path}/`));
    next({ docs: inside.map(docOf), empty: inside.length === 0, metadata });
  }
}
const publish = () => [...listeners].forEach(answer);
const cloudChanges = (change: () => void) =>
  act(async () => {
    change();
    publish();
  });

// Spied, not replaced by a factory: vitest hands the real module to the second
// of two overlapping `import()`s of a factory's, and these calls do overlap.
vi.mock("@/lib/firebase/db", { spy: true });
vi.mock("firebase/firestore", { spy: true });
vi.mocked(getDb).mockReturnValue({} as never);
const pathOf = ((_db: unknown, ...path: string[]) => path.join("/")) as never;
vi.mocked(firestore.doc).mockImplementation(pathOf);
vi.mocked(firestore.collection).mockImplementation(pathOf);
vi.mocked(firestore.serverTimestamp).mockReturnValue("now" as never);
vi.mocked(firestore.onSnapshot).mockImplementation(((path: string, ...rest: unknown[]) => {
  const [next, error] = rest.filter((arg) => typeof arg === "function") as [Listener["next"], Listener["error"]];
  const listener: Listener = { path, next, error };
  listeners.add(listener);
  queueMicrotask(() => listeners.has(listener) && answer(listener));
  return () => void listeners.delete(listener);
}) as never);
vi.mocked(firestore.updateDoc).mockImplementation((async (path: string, change: Doc) => {
  if (cloud.update) return cloud.update();
  // The rules: approved is final.
  if (cloud.docs.get(path)?.status === "approved") throw new Error("permission-denied");
  cloud.docs.set(path, { ...cloud.docs.get(path), ...change });
  publish();
}) as never);

interface Page {
  uid: string | null;
  projectId: string | null;
  items: QueueItem[];
  saveStatus: string | null;
}
const calls = vi.hoisted(() => ({ adopt: vi.fn(), create: vi.fn(), errorToast: vi.fn(), saveBook: vi.fn(async () => {}) }));
const page = vi.hoisted(() => ({
  state: null as unknown,
  subscribers: new Set<() => void>(),
  baseline: { current: null as string | null },
}));
const now = () => page.state as Page;
const setPage = (next: Partial<Page>) => {
  page.state = { ...now(), ...next };
  page.subscribers.forEach((wake) => wake());
};
const usePage = () =>
  useSyncExternalStore(
    (wake) => {
      page.subscribers.add(wake);
      return () => void page.subscribers.delete(wake);
    },
    now,
  );
/** As the page's save does: the baseline is what was written, then "saved". */
async function bookSaves() {
  await act(async () => setPage({ saveStatus: "saving" }));
  await act(async () => {
    page.baseline.current = JSON.stringify({ items: now().items, meta: { sections: [] } });
    setPage({ saveStatus: "saved" });
  });
}

const addReadyRecipes = async (next: QueueItem[]) => {
  const fresh = next.filter((item) => !now().items.some((have) => have.id === item.id));
  if (fresh.length > 0) setPage({ items: [...now().items, ...fresh] });
  return fresh.length;
};
vi.mock("@/app/print/state/stores", () => ({
  useBookIdentityStore: () => ({ savedProjectId: usePage().projectId, projectAttachChecked: true }),
  useProjectMetaStore: () => ({ meta: { sections: [] } }),
  usePrintJobStore: () => ({ items: usePage().items }),
  useQueueStore: () => ({ addReadyRecipes }),
  useSaveStateStore: () => ({ saveStatus: usePage().saveStatus, projectLoading: false, lastSavedFingerprintRef: page.baseline }),
  useToastStore: () => ({ showToast: vi.fn(), showErrorToast: calls.errorToast }),
}));
vi.mock("@/components/CookPilotAuth", () => ({
  useCookPilotAuth: () => {
    const { uid } = usePage();
    return { user: uid ? { uid, displayName: uid } : null, ready: true };
  },
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/collectRecipesLive", () => ({ collectRecipesLive: () => true, whenCollecting: () => [] }));

vi.mock("@/lib/collections", () => ({
  collectionUrl: (token: string) => `https://x/c/${token}`,
  adoptSubmissionPhotos: calls.adopt,
  createCollection: calls.create,
  updateCollection: vi.fn(),
  setCollectionStatus: vi.fn(),
}));
// Setting one up: all these tests ask is whether it is offered. Once made, what
// was sent is one of its two sides, and that is real.
vi.mock("@/app/print/features/collect/CollectionEditor", () => ({
  CollectionEditor: ({ collection, onSubmit, onClose, recipes }: {
    collection?: object;
    onSubmit: (details: object, accepting: boolean) => void;
    onClose: () => void;
    recipes: { showing: boolean; onShow: (show: boolean) => void; content: React.ReactNode };
  }) =>
    collection ? (
      <>
        <button onClick={onClose}>Back</button>
        <button onClick={() => recipes.onShow(false)}>To form</button>
        {recipes.showing ? recipes.content : null}
      </>
    ) : (
      <button onClick={() => onSubmit({ title: "Book" }, true)}>Set one up</button>
    ),
}));

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
const at = (uid: string, projectId = "book") => `products/recipePrinter/users/${uid}/collections/${projectId}`;
const collectionDoc = (uid: string, projectId = "book") => ({
  id: projectId, projectId, ownerUid: uid, title: "Book", message: "", ownerName: uid, coverUrl: null,
  status: "open", token: `token-${uid}`, maxSubmissions: 300, submissionCount: 0,
});
const send = (uid: string, title: string, extra: Doc = {}, projectId = "book") =>
  cloud.docs.set(`${at(uid, projectId)}/submissions/${title}`, {
    recipe: { title, ingredients: [{ raw: "salt" }], instructions: [] },
    itemId: `col-${title}`, contributorName: "Carol", photoUrls: [], method: "text", status: "pending", ...extra,
  });
const statusOf = (title: string) => cloud.docs.get(`${at("amelia")}/submissions/${title}`)?.status;

beforeEach(() => {
  cloud.docs.clear();
  listeners.clear();
  Object.assign(cloud, { outage: null, update: null });
  page.baseline.current = JSON.stringify({ items: [], meta: { sections: [] } });
  page.state = { uid: "amelia", projectId: "book", items: [], saveStatus: "saved" } satisfies Page;
  calls.adopt.mockReset().mockResolvedValue({ photoUrls: ["https://own/1.jpg"], missing: 0 });
  calls.create.mockReset();
  calls.errorToast.mockReset();
  calls.saveBook.mockReset().mockResolvedValue(undefined);
  cloud.docs.set(at("amelia"), collectionDoc("amelia"));
});
afterEach(cleanup);

/** Every render's account, and what of a collection it was given. */
let shown: Array<{ uid: string | null; projectId: string | null; started: boolean; waiting: number }> = [];
let entry: CollectRecipesEntry;
const getStudio = vi.fn();
function Book({ can }: { can: boolean }) {
  const { uid, projectId } = usePage();
  const collect = useCollect({ access: { can: () => can }, cookbookMode: true, openUpgrade: getStudio, bookPhotos: [], saveBook: calls.saveBook });
  entry = collect!;
  shown.push({ uid, projectId, started: entry.started, waiting: entry.waitingCount });
  return entry.page?.(entry.close) ?? null;
}
async function openBook(can = true) {
  shown = [];
  getStudio.mockReset();
  render(<Book can={can} />);
  await act(async () => {});
}
async function openInbox() {
  await act(async () => entry.open());
}
const inBook = () => now().items.map((item) => item.recipe!.title);
const waiting = () => screen.queryAllByRole("button", { name: /^Read / }).map((button) => button.getAttribute("aria-label")!.slice(5));
async function tick(...titles: string[]) {
  for (const title of titles) fireEvent.click(await screen.findByRole("checkbox", { name: `Add ${title}` }));
}
const addTicked = () => fireEvent.click(document.querySelector(".import-source-commit button")!);

it("never takes an inbox it couldn't read for one that isn't there", async () => {
  send("amelia", "Soup");
  for (const only of [undefined, /submissions$/]) {
    for (const mode of ["offline", "refused"] as const) {
      const name = `${only ? "submissions" : "collection"} ${mode}`;
      cloud.outage = { mode, only };
      // Without the plan, an unread collection isn't a reason to sell one either.
      await openBook(false);
      await openInbox();
      expect(await screen.findByRole("alert"), name).toBeTruthy();
      expect(screen.queryByText("Set one up"), name).toBeNull();
      expect(screen.queryByRole("textbox"), `${name}: no link to share as if it were empty`).toBeNull();
      expect(getStudio, name).not.toHaveBeenCalled();

      cloud.outage = null;
      // Back online the listener answers by itself; one that was refused is over.
      if (mode === "offline") await cloudChanges(() => {});
      else fireEvent.click(screen.getByRole("button", { name: /try again/i }));
      await waitFor(() => expect(waiting(), name).toEqual(["Soup"]));
      cleanup();
    }
  }
});

it("records an approval only once the book holding it is saved", async () => {
  send("amelia", "Soup");
  await openBook();
  await openInbox();
  await tick("Soup");
  addTicked();
  await waitFor(() => expect(inBook()).toEqual(["Soup"]));
  await act(async () => setPage({ saveStatus: "error" }));
  expect(statusOf("Soup")).toBe("pending");

  // The tab closes with the save never landing: it is back to be added again.
  cleanup();
  setPage({ items: [], saveStatus: "saved" });
  await openBook();
  await openInbox();
  await waitFor(() => expect(waiting()).toEqual(["Soup"]));
  await tick("Soup");
  addTicked();
  await waitFor(() => expect(inBook()).toEqual(["Soup"]));
  await bookSaves();
  await waitFor(() => expect(statusOf("Soup")).toBe("approved"));

  // Taken out of the book later, it stays out.
  await act(async () => setPage({ items: [] }));
  await bookSaves();
  await openInbox();
  expect(entry.waitingCount).toBe(0);
});

it("finishes adding when recording it fails or never answers, and records it next time", async () => {
  for (const update of [() => new Promise<void>(() => {}), () => Promise.reject(new Error("unavailable"))]) {
    send("amelia", "Soup");
    setPage({ items: [] });
    cloud.update = update;
    await openBook();
    await openInbox();
    await tick("Soup");
    expect(document.querySelector("[role=dialog]")).toBeTruthy();
    addTicked();
    // It closes on them, as adding always does.
    await waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
    expect(inBook()).toEqual(["Soup"]);
    await bookSaves();
    expect(statusOf("Soup")).toBe("pending");
    cleanup();

    cloud.update = null;
    await openBook();
    await waitFor(() => expect(statusOf("Soup")).toBe("approved"));
    expect(entry.waitingCount).toBe(0);
    expect(inBook()).toEqual(["Soup"]);
    cleanup();
  }
});

it("adds nothing while its photo can't be copied, then the recipe once with one photo", async () => {
  send("amelia", "Soup", { photoUrls: ["https://waiting/1.jpg"] });
  await openBook();
  await openInbox();
  await tick("Soup");
  for (const refusal of [() => Promise.reject(new Error("timeout")), () => Promise.resolve(null)]) {
    calls.adopt.mockImplementationOnce(refusal);
    addTicked();
    await screen.findByRole("alert");
    expect(inBook()).toEqual([]);
    expect(waiting()).toEqual(["Soup"]);
  }
  addTicked();
  addTicked();
  await waitFor(() => expect(inBook()).toEqual(["Soup"]));
  expect(now().items[0]!.recipe!.image).toBe("https://own/1.jpg");
});

it("shows and adds nothing of one account's or book's in another", async () => {
  send("amelia", "Soup", { photoUrls: ["https://waiting/1.jpg"] });
  // The next account's copy of the same book has the same id.
  for (const next of [{ uid: null, projectId: "book" }, { uid: "bob", projectId: "book" }, { uid: "amelia", projectId: "other" }]) {
    const name = JSON.stringify(next);
    let copied = (_photos: object) => {};
    calls.adopt.mockImplementationOnce(() => new Promise((resolve) => (copied = resolve)));
    setPage({ uid: "amelia", projectId: "book", items: [] });
    await openBook();
    await openInbox();
    await tick("Soup");
    addTicked();
    await waitFor(() => expect(calls.adopt).toHaveBeenCalled());

    shown = [];
    await act(async () => setPage(next));
    await act(async () => copied({ photoUrls: ["https://own/1.jpg"], missing: 0 }));
    expect(shown.length, name).toBeGreaterThan(0);
    expect(shown.filter((render) => render.started || render.waiting > 0), name).toEqual([]);
    expect(screen.queryByText("Soup"), name).toBeNull();
    expect(inBook(), name).toEqual([]);
    cleanup();
    calls.adopt.mockClear();
  }
});

it("doesn't offer the next account a link the last one just made", async () => {
  cloud.docs.clear();
  calls.create.mockResolvedValue({ status: "ok", collection: collectionDoc("amelia") });
  await openBook();
  await openInbox();
  fireEvent.click(await screen.findByText("Set one up"));
  await waitFor(() => expect(entry.started).toBe(true));
  await act(async () => setPage({ uid: "bob" }));
  expect(entry.started).toBe(false);
});

it("leaves alone what was decided elsewhere, or arrived, while adding several", async () => {
  for (const title of ["Pie", "Soup", "Stew", "Rolls"]) send("amelia", title, { photoUrls: ["https://waiting/1.jpg"] });
  await openBook();
  await openInbox();
  await tick("Pie", "Soup", "Stew", "Rolls");
  let copied = (_photos: object) => {};
  calls.adopt.mockImplementationOnce(() => new Promise((resolve) => (copied = resolve)));
  addTicked();
  await waitFor(() => expect(calls.adopt).toHaveBeenCalledTimes(1));
  const first = calls.adopt.mock.calls[0]![1] as string;
  const [added, declined, last] = ["Pie", "Soup", "Stew", "Rolls"].filter((title) => title !== first) as [string, string, string];
  // Another device adds one and declines another, and Bars comes in.
  await cloudChanges(() => {
    send("amelia", added, { status: "approved" });
    send("amelia", declined, { status: "declined" });
    send("amelia", "Bars");
  });
  await act(async () => copied({ photoUrls: ["https://own/1.jpg"], missing: 0 }));
  await waitFor(() => expect(inBook()).toEqual([first, last]));
  await bookSaves();
  await waitFor(() => expect(statusOf(last)).toBe("approved"));
  expect([statusOf(added), statusOf(declined), statusOf("Bars")]).toEqual(["approved", "declined", "pending"]);
  expect(entry.waitingCount).toBe(1);
});

it("adds nothing from a collection that goes away while its recipe is being added", async () => {
  send("amelia", "Soup", { photoUrls: ["https://waiting/1.jpg"] });
  await openBook();
  await openInbox();
  await tick("Soup");
  let copied = (_urls: string[] | null) => {};
  calls.adopt.mockImplementationOnce(() => new Promise((resolve) => (copied = resolve)));
  addTicked();
  await waitFor(() => expect(calls.adopt).toHaveBeenCalled());
  await cloudChanges(() => cloud.docs.clear());
  await act(async () => copied(null));
  expect(inBook()).toEqual([]);
  expect(entry.started).toBe(false);
});

it("opens on what was sent every time, even after leaving it on the form", async () => {
  send("amelia", "Soup");
  await openBook();
  for (let time = 0; time < 2; time += 1) {
    await openInbox();
    await waitFor(() => expect(waiting()).toEqual(["Soup"]));
    fireEvent.click(screen.getByText("To form"));
    expect(waiting()).toEqual([]);
    // Back leaves the collection from either side, not to the other one.
    fireEvent.click(screen.getByText("Back"));
    await waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
  }
});

it("saves a cookbook that was never saved before opening, saying it is on its way, and says so when it can't", async () => {
  cloud.docs.clear();
  const unsaved = { projectId: null, saveStatus: null };
  const lands = () => act(async () => setPage({ projectId: "book", saveStatus: "saved" }));

  // A new cookbook nobody has touched (app/print/state/untouchedBook.ts).
  setPage(unsaved);
  let written = () => {};
  calls.saveBook.mockImplementationOnce(() => {
    setPage({ saveStatus: "saving" });
    return new Promise<void>((resolve) => (written = resolve));
  });
  await openBook();
  await openInbox();
  await openInbox();
  expect(calls.saveBook).toHaveBeenCalledTimes(1);
  expect(entry.opening).toBe(true);
  await lands();
  written();
  expect(await screen.findByText("Set one up")).toBeTruthy();
  expect(entry.opening).toBe(false);
  expect(calls.errorToast).not.toHaveBeenCalled();
  cleanup();

  // The save waits for the account to be read, and answers before it has run.
  setPage(unsaved);
  calls.saveBook.mockImplementationOnce(async () => setPage({ saveStatus: "saving" }));
  await openBook();
  await openInbox();
  expect(entry.opening).toBe(true);
  await lands();
  expect(await screen.findByText("Set one up")).toBeTruthy();
  cleanup();

  // It fails, or writes nothing: said, and the next press tries again.
  for (const saveStatus of ["error", null]) {
    calls.errorToast.mockReset();
    setPage(unsaved);
    calls.saveBook.mockImplementationOnce(async () => setPage({ saveStatus }));
    await openBook();
    await openInbox();
    await waitFor(() => expect(calls.errorToast, String(saveStatus)).toHaveBeenCalledTimes(1));
    expect(entry.opening).toBe(false);
    calls.saveBook.mockImplementationOnce(async () => setPage({ projectId: "book", saveStatus: "saved" }));
    await openInbox();
    expect(await screen.findByText("Set one up")).toBeTruthy();
    cleanup();
  }

  // Signed out, the save asks for sign-in: nothing opens by itself after.
  setPage({ ...unsaved, uid: null });
  await openBook();
  await openInbox();
  expect(calls.saveBook).toHaveBeenCalled();
  expect(entry.opening).toBe(false);
  expect(calls.errorToast).toHaveBeenCalledTimes(1);
});

it("adds a recipe whose photo is gone, and says which ones went in without it", async () => {
  for (const title of ["Soup", "Pie", "Bread"]) send("amelia", title, { photoUrls: ["https://waiting/1.jpg"] });
  calls.adopt.mockImplementation(async (_project: string, id: string) =>
    id === "Bread" ? { photoUrls: ["https://own/1.jpg"], missing: 0 } : { photoUrls: [], missing: 1 });
  await openBook();
  await openInbox();
  await tick("Soup", "Pie", "Bread");
  addTicked();
  await waitFor(() => expect([...inBook()].sort()).toEqual(["Bread", "Pie", "Soup"]));
  await waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
  // One toast replaces another, so the last has to name them all.
  const said = calls.errorToast.mock.lastCall![0] as string;
  for (const title of ["Soup", "Pie"]) expect(said).toContain(title);
  expect(said).not.toContain("Bread");
});
