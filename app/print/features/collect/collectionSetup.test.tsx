// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { useCollect } from "@/app/print/features/collect";
import type { CollectRecipesEntry } from "@/components/import/CollectRecipesContext";
import type { RecipeCollection } from "@/lib/book/collection";
import { openCollectOnArrival } from "@/lib/collectArrival";
import { forgetPublishPresses } from "@/lib/collectionDraft";

/* Setting a collection up before having Studio (Amelia, 2027-01-01): the form
   is real, and so is what keeps it. Getting Studio can reload the page to sign
   in and again to pay, so "a reload" here is a new page over the same browser. */

interface Page {
  uid: string | null;
  projectId: string | null;
  bookId: string;
  studio: boolean;
  saveStatus: string | null;
  /** The account already has a collection for this book. */
  existing: RecipeCollection | null;
}
const page = vi.hoisted(() => ({ state: null as unknown, subscribers: new Set<() => void>() }));
const now = () => page.state as Page;
const setPage = (next: Partial<Page>) => {
  page.state = { ...now(), ...next };
  page.subscribers.forEach((wake) => wake());
};
const usePage = () =>
  useSyncExternalStore((wake) => (page.subscribers.add(wake), () => void page.subscribers.delete(wake)), now);

const calls = vi.hoisted(() => ({ create: vi.fn(), store: vi.fn(), saveBook: vi.fn(), studio: vi.fn(), errorToast: vi.fn(), addRecipes: vi.fn(), track: vi.fn() }));
/** This browser's IndexedDB. */
const idb = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/lib/idb", () => ({
  idbStore: () => ({
    put: async (key: string, value: unknown) => (idb.set(key, value), true),
    get: async (key: string) => idb.get(key) ?? null,
    remove: async (key: string) => void idb.delete(key),
  }),
}));
vi.mock("@/app/print/state/collectionInbox", () => ({
  useCollectionInbox: ({ uid, projectId }: { uid: string | null; projectId: string | null }) => ({
    collection: uid && projectId ? now().existing : null,
    loaded: Boolean(uid && projectId),
    failed: false,
    retry: () => {},
    inbox: { waiting: [], added: [], declined: [], toMarkApproved: [] },
    waitingCount: 0,
    setStatus: async () => {},
  }),
}));
vi.mock("@/app/print/state/stores", () => ({
  useAddDialogStore: () => ({ setAddDialogFrom: vi.fn(), setSwapDialogOpen: vi.fn(), setShowAddRecipeDialog: calls.addRecipes }),
  useBookIdentityStore: () => ({ savedProjectId: usePage().projectId, projectAttachChecked: true, workingId: (id: string) => id }),
  useProjectMetaStore: () => ({ meta: { sections: [], projectId: usePage().bookId, projectTitle: "Our book" } }),
  usePrintJobStore: () => ({ items: [] }),
  useQueueStore: () => ({ addReadyRecipes: vi.fn() }),
  useSaveStateStore: () => ({ saveStatus: usePage().saveStatus, projectLoading: false, lastSavedFingerprintRef: { current: null } }),
  useToastStore: () => ({ showToast: vi.fn(), showErrorToast: calls.errorToast, showDoneToast: vi.fn() }),
}));
vi.mock("@/components/CookPilotAuth", () => ({
  useCookPilotAuth: () => {
    const { uid } = usePage();
    return { user: uid ? { uid, displayName: "Amelia W" } : null, ready: true };
  },
}));
vi.mock("@/lib/analytics", () => ({ track: calls.track, registerCollectionReferral: vi.fn() }));
vi.mock("@/lib/collections", () => ({
  collectionUrl: (token: string) => `https://x/c/${token}`,
  createCollection: calls.create,
  updateCollection: vi.fn(),
  setCollectionStatus: vi.fn(),
  replaceCollectionLink: vi.fn(),
  collectionEmailsOn: async () => true,
  collectionLookedAt: async () => {},
  newCollectionKey: () => "key",
}));
vi.mock("@/lib/photoStorage", () => ({ materializeDataUrl: calls.store, storeCroppedPhoto: calls.store }));

beforeAll(async () => {
  // Loaded on demand, which a busy machine can take over a second to do.
  await import("@/app/print/features/collect/CollectionDialog");
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  URL.createObjectURL = () => "blob:kept";
});
beforeEach(() => {
  window.localStorage.clear();
  idb.clear();
  for (const call of Object.values(calls)) call.mockReset();
  calls.create.mockImplementation(async (projectId: string, details: object) => ({
    status: "ok",
    collection: { id: projectId, projectId, ownerUid: now().uid, status: "open", token: "t", maxSubmissions: 300, submissionCount: 0, ...details },
  }));
  calls.store.mockImplementation(async (url: string) => `https://stored/${url.slice(0, 4)}`);
  calls.saveBook.mockImplementation(async () => setPage({ projectId: now().bookId, saveStatus: "saved" }));
  page.state = { uid: null, projectId: null, bookId: "book", studio: false, saveStatus: null, existing: null } satisfies Page;
});
afterEach(cleanup);

let entry: CollectRecipesEntry;
function Book() {
  const { studio } = usePage();
  entry = useCollect({ access: { can: () => studio }, cookbookMode: true, openUpgrade: calls.studio, bookPhotos: [], saveBook: calls.saveBook })!;
  return entry.page?.(entry.close) ?? null;
}
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));
async function openPage(press = true) {
  cleanup();
  render(<Book />);
  await settle();
  if (!press) return;
  await act(async () => entry.open());
  await waitFor(() => expect(title()).toBeTruthy());
}
const title = () => document.querySelector<HTMLInputElement>("#collection-title");
const typeTitle = (value: string) => fireEvent.change(title()!, { target: { value } });
const publish = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Save & publish" }));
  await settle();
};
const sharing = () => screen.queryByRole("heading", { name: /ready to share/ });

it("is set up and seen by anyone, and only publishing asks for Studio", async () => {
  for (const who of [{ uid: null }, { uid: "amelia" }, { uid: "amelia", projectId: "book" }]) {
    const name = JSON.stringify(who);
    window.localStorage.clear();
    setPage({ projectId: null, ...who });
    calls.studio.mockReset();
    await openPage();
    expect(title()!.value, name).toBe("Our book");
    expect(calls.studio, name).not.toHaveBeenCalled();
    expect(calls.saveBook, name).not.toHaveBeenCalled();
    // What people will see follows what is typed.
    typeTitle(`Gran's book ${name}`);
    expect(within(screen.getByRole("group", { name: "Preview", hidden: true })).getByText(`Gran's book ${name}`)).toBeTruthy();
    expect(screen.getByText(/Set up your page for free/)).toBeTruthy();

    await publish();
    expect(calls.studio, name).toHaveBeenCalledTimes(1);
    // Nothing left this browser, and the form is still there to go back to.
    expect([calls.create, calls.store, calls.saveBook].map((call) => call.mock.calls.length), name).toEqual([0, 0, 0]);
    expect(title()!.value, name).toBe(`Gran's book ${name}`);
  }
});

it("carries on publishing once they have Studio, with or without a reload, and only once", async () => {
  for (const reloads of [0, 1, 2]) {
    window.localStorage.clear();
    calls.create.mockClear();
    setPage({ uid: null, projectId: null, studio: false, saveStatus: null });
    await openPage();
    typeTitle("Gran's book");
    await publish();
    if (reloads > 0) await openPage(false);
    await act(async () => setPage({ uid: "amelia" }));
    if (reloads > 1) await openPage(false);
    expect(calls.create, `${reloads}`).not.toHaveBeenCalled();

    await act(async () => setPage({ studio: true }));
    await waitFor(() => expect(sharing(), `${reloads}`).toBeTruthy());
    // Add recipes draws it, so a page that came back opens that too.
    expect(calls.addRecipes).toHaveBeenLastCalledWith(true);
    expect(calls.create, `${reloads}`).toHaveBeenCalledTimes(1);
    expect(calls.create.mock.calls[0]!.slice(0, 2), `${reloads}`).toEqual(["book", expect.objectContaining({ title: "Gran's book" })]);
    // Published: the next visit opens nothing and makes nothing.
    await openPage(false);
    expect(title()).toBeNull();
    expect(calls.create).toHaveBeenCalledTimes(1);
  }
});

it("publishes nothing later for a press that was turned down, is old, or was in another book or account", async () => {
  const later = vi.spyOn(Date, "now");
  const real = Date.now();
  const cases: Array<[string, () => void, Partial<Page>]> = [
    ["Studio closed", forgetPublishPresses, {}],
    ["an hour on", () => void later.mockReturnValue(real + 60 * 60 * 1000), {}],
    ["another book", () => {}, { bookId: "other" }],
    ["another account", () => {}, { uid: "bob" }],
    ["it has one already", () => {}, { projectId: "book", existing: { id: "book" } as RecipeCollection }],
  ];
  for (const [name, happens, next] of cases) {
    window.localStorage.clear();
    later.mockReturnValue(real);
    setPage({ uid: "amelia", projectId: null, bookId: "book", studio: false, existing: null });
    await openPage();
    typeTitle("Gran's book");
    await publish();
    happens();
    setPage({ ...next, studio: true });
    await openPage(false);
    expect(calls.create, name).not.toHaveBeenCalled();
    expect(title(), name).toBeNull();
  }
  later.mockRestore();
});

it("keeps what was filled in for its own book and account, and nobody else's", async () => {
  setPage({ uid: "amelia" });
  await openPage();
  typeTitle("Gran's book");
  await settle();
  for (const [next, shown] of [
    [{}, "Gran's book"],
    [{ bookId: "other" }, "Our book"],
    [{ uid: "bob" }, "Our book"],
    [{ uid: null }, "Our book"],
    [{ uid: "amelia", studio: true }, "Gran's book"],
  ] as const) {
    setPage({ uid: "amelia", bookId: "book", studio: false, ...next });
    await openPage();
    expect(title()!.value, JSON.stringify(next)).toBe(shown);
  }

  // Started signed out, it's whoever signs in with that book's.
  window.localStorage.clear();
  setPage({ uid: null, bookId: "book", studio: false });
  await openPage();
  typeTitle("Signed out");
  await settle();
  setPage({ uid: "bob" });
  await openPage();
  expect(title()!.value).toBe("Signed out");
});

it("comes along when someone signed out starts again in a new cookbook", async () => {
  await openPage();
  typeTitle("Maya's shower");
  await settle();
  setPage({ bookId: "second" });
  await openPage();
  expect(title()!.value).toBe("Maya's shower");
  typeTitle("Maya's shower!");
  await settle();
  // One page, not a copy left behind for the next cookbook to find.
  setPage({ uid: "amelia", bookId: "book" });
  await openPage();
  expect(title()!.value).toBe("Our book");
  setPage({ uid: "amelia", bookId: "second" });
  await openPage();
  expect(title()!.value).toBe("Maya's shower!");
});

it("says so, and keeps the form, when the cookbook doesn't save or the page doesn't publish", async () => {
  setPage({ uid: "amelia", studio: true });
  await openPage();
  typeTitle("Gran's book");
  const failures: Array<[string, () => void]> = [
    ["the save fails", () => calls.saveBook.mockImplementationOnce(async () => setPage({ saveStatus: "error" }))],
    ["nothing is written", () => calls.saveBook.mockImplementationOnce(async () => setPage({ saveStatus: null }))],
    ["publishing fails", () => calls.create.mockRejectedValueOnce(new Error("offline"))],
  ];
  for (const [name, happens] of failures) {
    happens();
    await publish();
    expect((await screen.findByRole("alert")).textContent, name).toBeTruthy();
    expect(title()!.value, name).toBe("Gran's book");
    expect(sharing(), name).toBeNull();
  }
  // Closed and opened again, it waits to be asked, and the same press works.
  await act(async () => entry.close());
  await act(async () => entry.open());
  await settle();
  expect(calls.create).toHaveBeenCalledTimes(1);
  await publish();
  await waitFor(() => expect(sharing()).toBeTruthy());
});

it("waits for a save that answers before it has landed", async () => {
  setPage({ uid: "amelia", studio: true });
  calls.saveBook.mockImplementationOnce(async () => setPage({ saveStatus: "saving" }));
  await openPage();
  await publish();
  expect(calls.create).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).toBeNull();
  await act(async () => setPage({ projectId: "book", saveStatus: "saved" }));
  await waitFor(() => expect(sharing()).toBeTruthy());
});

it("opens on the form for someone who came from the page about collecting", async () => {
  await openPage(false);
  expect(title()).toBeNull();
  await act(async () => openCollectOnArrival());
  await waitFor(() => expect(title()).toBeTruthy());
  expect(calls.addRecipes).toHaveBeenCalledWith(true);
  expect(calls.track).toHaveBeenCalledWith("collection_opened", { collectionId: "book", started: false, locked: true, from: "landing_page" });
});
