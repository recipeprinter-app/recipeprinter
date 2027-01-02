// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SavedWorkCard } from "@/components/SavedWorkCard";
import { rememberCookPilotSignedIn } from "@/lib/cookPilotSession";
import { writeAll } from "@/lib/localProjects";
import { rememberLocally } from "@/lib/localRecipeHistory";
import type { LibraryRecipeDoc } from "@/lib/recipeLibrary";
import type { PrintProject } from "@/types/recipe";

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  projects: vi.fn(async (_uid: string): Promise<unknown[]> => []),
  project: vi.fn(async (_uid: string, _id: string): Promise<unknown> => null),
  kept: vi.fn((): unknown[] => []),
  asked: vi.fn(),
  firebase: vi.fn(),
  auth: { user: null as unknown, tell: (_user: unknown) => {} },
}));
vi.mock("@/lib/analytics", async (original) => ({ ...(await original<typeof import("@/lib/analytics")>()), track: mocks.track }));
vi.mock("@/lib/printProjects", async (original) => ({
  ...(await original<typeof import("@/lib/printProjects")>()),
  loadPrintProjectSummaries: mocks.projects,
  loadPrintProject: mocks.project,
}));
vi.mock("@/lib/firebase/db", () => ({ getDb: () => ({}) }));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  collection: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  limit: mocks.asked,
  getDocsFromServer: async () => ({ docs: mocks.kept().map((entry) => ({ id: (entry as { id: string }).id, data: () => entry })) }),
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => {
    mocks.firebase();
    return {
      onAuthStateChanged: (listener: (user: unknown) => void) => {
        mocks.auth.tell = listener;
        listener(mocks.auth.user);
        return () => {};
      },
    };
  },
}));

const ana = { uid: "ana", isAnonymous: false };
const recipe = (title: string) => ({ title, ingredients: [{ raw: title }], instructions: [] });
const item = (title: string) => ({ id: title, status: "ready", recipe: recipe(title) });
const shelved = (id: string, more: object = {}) =>
  ({ id, kind: "cookbook", title: id, ownerUid: "", updatedAt: Date.now(), sections: [{ id: "s", items: [item("Soup"), item("Pie")] }], ...more }) as unknown as PrintProject;
const saved = (id: string, more: object = {}) =>
  ({ id, kind: "cookbook", title: id, ownerUid: "ana", recipeCount: 24, coverThumbs: [], sections: [], updatedAt: Date.now(), ...more });
const kept = (count: number, more: object = {}) =>
  Array.from({ length: count }, (_, at) => ({ id: `r${at}`, title: `R${at}`, method: "url", source: "", importedAt: at, recipe: recipe(`R${at}`), ...more })) as Array<LibraryRecipeDoc & { id: string }>;
const card = () => document.querySelector("section");
const open = vi.fn((_page: string) => true);
const show = (kind: "cards" | "cookbook" = "cookbook") => render(<SavedWorkCard kind={kind} onOpen={open} />);
const signIn = () => {
  rememberCookPilotSignedIn(true);
  mocks.auth.user = ana;
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.auth.user = null;
  mocks.projects.mockResolvedValue([]);
  mocks.project.mockResolvedValue(null);
  mocks.kept.mockReturnValue([]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each([
  ["nothing", () => {}],
  ["two recipes", () => rememberLocally(kept(2))],
  ["only recipe cards, on the cookbook tab", () => writeAll({ soup: shelved("soup", { kind: "printProject" }) })],
  ["only an account's cookbook", () => writeAll({ anas: shelved("anas", { ownerUid: "ana" }) })],
])("shows a signed-out visitor with %s nothing, and never asks for Firebase", async (_case, prepare) => {
  prepare();
  show();
  await act(async () => {});
  expect(card()).toBeNull();
  expect(mocks.firebase).not.toHaveBeenCalled();
  expect(mocks.track).not.toHaveBeenCalled();
});

it("shows this browser's recipes, and where both tiles lead", async () => {
  rememberLocally(kept(3));
  show();
  await screen.findByText("My recipes");
  expect(card()!.textContent).toContain("3 recipes");
  expect(card()!.textContent).toContain("Saved in this browser");
  expect(mocks.firebase).not.toHaveBeenCalled();
  // Recorded just after it is drawn.
  await waitFor(() => expect(mocks.track).toHaveBeenCalled());
  expect(mocks.track.mock.calls).toEqual([["saved_work_card_shown", { card: "recipes", signedIn: false, recipes: 3, projects: 0 }]]);
  expect(screen.getByRole("link", { name: "My recipes" }).getAttribute("href")).toBe("/projects?view=recipes");
  const create = screen.getByRole("link", { name: "Create a cookbook" });
  expect(create.getAttribute("href")).toBe("/projects?view=recipes&choose=all");
  create.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(create);
  expect(mocks.track).toHaveBeenLastCalledWith("saved_work_card_pressed", { card: "recipes", choice: "create_cookbook", signedIn: false, recipes: 3 });
});

it("shows cookbooks instead once there is one, and opens the one pressed", () => {
  rememberLocally(kept(3));
  writeAll({ older: shelved("older", { updatedAt: Date.now() - 1 }), mine: shelved("mine") });
  show();
  expect(card()!.textContent).toContain("mine");
  expect(card()!.textContent).toContain("2 recipes");
  expect(screen.queryByText("My recipes")).toBeNull();
  expect(screen.queryByRole("link", { name: /^View all/ })).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "mine" }));
  expect(open).toHaveBeenCalledWith("/print?project=mine");
});

it("shows recipe cards under Print recipes and cookbooks under Make a cookbook, counting each once", () => {
  rememberLocally(kept(5));
  writeAll({ book: shelved("book"), soup: shelved("soup", { kind: "printProject" }) });
  const { rerender } = show("cards");
  const names = () => screen.getAllByRole("link").map((link) => link.textContent);
  expect(names()).toEqual(["soup"]);
  rerender(<SavedWorkCard kind="cookbook" onOpen={open} />);
  expect(names()).toEqual(["book"]);
  rerender(<SavedWorkCard kind="cards" onOpen={open} />);
  expect(names()).toEqual(["soup"]);
  expect(mocks.track.mock.calls.map(([, { card }]) => card)).toEqual(["cards", "cookbook"]);
});

it("counts a collection or a cookbook, never a recipe on its own, and each tab's link opens its own list", async () => {
  signIn();
  mocks.projects.mockResolvedValue([
    saved("Pumpkin Bread", { kind: "printProject", recipeCount: 1, updatedAt: Date.now() - 2 * 86_400_000 }),
    saved("Cookie swap", { kind: "printProject", recipeCount: 4 }),
    saved("First book", { recipeCount: 1 }),
  ]);
  const { rerender } = show("cards");
  await screen.findByText("Pumpkin Bread");
  const tile = (name: string) => screen.getByRole("link", { name }).closest("li")!.textContent;
  const all = () => screen.getByRole("link", { name: /^View all/ }).getAttribute("href");
  expect(tile("Pumpkin Bread")).not.toMatch(/\d+ recipe/);
  expect(tile("Cookie swap")).toContain("4 recipes");
  // Both say when they were last changed.
  expect(tile("Pumpkin Bread")).toContain("2 days ago");
  expect(tile("Cookie swap")).toContain("just now");
  expect(all()).toBe("/projects?view=recipes");
  rerender(<SavedWorkCard kind="cookbook" onOpen={open} />);
  expect(tile("First book")).toContain("1 recipe");
  expect(all()).toBe("/projects?view=projects&show=cookbooks");
});

it("reads an account's recipes only on the cookbook tab", async () => {
  signIn();
  mocks.kept.mockReturnValue(kept(5));
  const { rerender } = show("cards");
  await waitFor(() => expect(mocks.projects).toHaveBeenCalled());
  await act(async () => {});
  expect(card()).toBeNull();
  expect(mocks.asked).not.toHaveBeenCalled();
  rerender(<SavedWorkCard kind="cookbook" onOpen={open} />);
  await screen.findByText("My recipes");
  // And gone with the account.
  act(() => mocks.auth.tell(null));
  expect(card()).toBeNull();
});

it("shows a signed-in cook their account's cookbook without reading their recipes, and takes it away at sign-out", async () => {
  signIn();
  mocks.projects.mockResolvedValue([saved("Nana's Table"), saved("Chili", { kind: "printProject", updatedAt: Date.now() + 1 })]);
  show();
  await screen.findByText("Nana's Table");
  expect(card()!.textContent).not.toContain("browser");
  expect(card()!.textContent).not.toContain("Chili");
  expect(screen.getByRole("link", { name: /^View all/ }).getAttribute("href")).toBe("/projects?view=projects&show=cookbooks");
  expect(mocks.asked).not.toHaveBeenCalled();
  act(() => mocks.auth.tell(null));
  expect(card()).toBeNull();
});

it.each([
  ["all of them", 12, "12 recipes,"],
  // Only the newest are read here, so the number never claims to be all.
  ["more than are read", 61, "+ recipes,"],
])("counts a signed-in cook's recipes: %s", async (_case, count, words) => {
  signIn();
  mocks.kept.mockReturnValue(kept(count));
  show();
  await screen.findByText("My recipes");
  expect(card()!.textContent).toContain(words);
  expect(mocks.asked).toHaveBeenCalledWith(61);
});

it("counts recipes in projects saved before recipes were kept on their own", async () => {
  signIn();
  mocks.kept.mockReturnValue(kept(1));
  mocks.projects.mockResolvedValue([saved("old", { kind: "printProject", updatedAt: Date.UTC(2026, 9, 1) }), saved("new", { kind: "printProject" })]);
  mocks.project.mockResolvedValue(shelved("old", { kind: "printProject" }));
  show();
  await screen.findByText("My recipes");
  expect(card()!.textContent).toContain("3 recipes");
  expect(mocks.project.mock.calls.map(([, id]) => id)).toEqual(["old"]);
});

it("leaves out recipes the cook deleted", async () => {
  signIn();
  mocks.kept.mockReturnValue([...kept(3), { ...kept(1)[0], id: "h", hidden: true, rowKey: "d_r0", recipe: {} }]);
  show();
  await waitFor(() => expect(mocks.asked).toHaveBeenCalled());
  await act(async () => {});
  expect(card()).toBeNull();
});

it("never shows an answer that arrives after its account has signed out", async () => {
  signIn();
  let answer = (_projects: unknown[]) => {};
  mocks.projects.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  show();
  await waitFor(() => expect(mocks.projects).toHaveBeenCalledWith("ana"));
  act(() => rememberCookPilotSignedIn(false));
  await act(async () => answer([saved("Nana's Table")]));
  expect(card()).toBeNull();
});

it.each([
  ["refused", () => Promise.reject(new Error("offline"))],
  ["never answered", () => new Promise<unknown[]>(() => {})],
])("shows nothing, and holds no space, when the account is %s", async (_case, read) => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  signIn();
  // What this browser holds isn't passed off as the account's.
  rememberLocally(kept(5));
  mocks.projects.mockImplementation(read);
  const { container } = show();
  await waitFor(() => expect(mocks.projects).toHaveBeenCalled());
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
  expect(container.childElementCount).toBe(0);
});
