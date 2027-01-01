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
const show = () => render(<SavedWorkCard onOpen={open} />);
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
  ["only a printing project", () => writeAll({ soup: shelved("soup", { kind: "printProject" }) })],
  ["only an account's cookbook", () => writeAll({ anas: shelved("anas", { ownerUid: "ana" }) })],
])("shows a signed-out visitor with %s nothing, and never asks for Firebase", async (_case, prepare) => {
  prepare();
  show();
  await act(async () => {});
  expect(card()).toBeNull();
  expect(mocks.firebase).not.toHaveBeenCalled();
  expect(mocks.track).not.toHaveBeenCalled();
});

it("shows this browser's recipes, and where both buttons lead", () => {
  rememberLocally(kept(3));
  show();
  expect(card()!.textContent).toContain("3 recipes saved in this browser");
  expect(mocks.firebase).not.toHaveBeenCalled();
  expect(mocks.track.mock.calls).toEqual([["saved_work_card_shown", { card: "recipes", signedIn: false, recipes: 3 }]]);
  expect(screen.getByRole("link", { name: "See recipes" }).getAttribute("href")).toBe("/projects?view=recipes");
  const create = screen.getByRole("link", { name: "Create a cookbook" });
  expect(create.getAttribute("href")).toBe("/projects?view=recipes&choose=all");
  create.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(create);
  expect(mocks.track).toHaveBeenLastCalledWith("saved_work_card_pressed", { choice: "create_cookbook", signedIn: false, recipes: 3 });
});

it("shows a cookbook instead once there is one, and opens it", () => {
  rememberLocally(kept(3));
  writeAll({ mine: shelved("mine") });
  show();
  expect(card()!.textContent).toContain("mine");
  expect(card()!.textContent).toContain("2 recipes · Saved in this browser");
  expect(screen.queryByText("Your recipes")).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "Open cookbook" }));
  expect(open).toHaveBeenCalledWith("/print?project=mine");
});

it("shows a signed-in cook their account's cookbook without reading their recipes, and takes it away at sign-out", async () => {
  signIn();
  mocks.projects.mockResolvedValue([saved("Nana's Table"), saved("Chili", { kind: "printProject", updatedAt: Date.now() + 1 })]);
  show();
  await screen.findByText("Nana's Table");
  expect(card()!.textContent).not.toContain("browser");
  expect(mocks.asked).not.toHaveBeenCalled();
  act(() => mocks.auth.tell(null));
  expect(card()).toBeNull();
});

it.each([
  ["all of them", 12, "12 recipes saved to your account"],
  // Only the newest are read here, so the number never claims to be all.
  ["more than are read", 61, "+ recipes saved to your account"],
])("counts a signed-in cook's recipes: %s", async (_case, count, words) => {
  signIn();
  mocks.kept.mockReturnValue(kept(count));
  show();
  await screen.findByText("Your recipes");
  expect(card()!.textContent).toContain(words);
  expect(mocks.asked).toHaveBeenCalledWith(61);
});

it("counts recipes in projects saved before recipes were kept on their own", async () => {
  signIn();
  mocks.kept.mockReturnValue(kept(1));
  mocks.projects.mockResolvedValue([saved("old", { kind: "printProject", updatedAt: Date.UTC(2026, 9, 1) }), saved("new", { kind: "printProject" })]);
  mocks.project.mockResolvedValue(shelved("old", { kind: "printProject" }));
  show();
  await screen.findByText("Your recipes");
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
