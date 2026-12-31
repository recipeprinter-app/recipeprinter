// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PickUpWhereYouLeftOff } from "@/components/PickUpWhereYouLeftOff";
import { rememberCookPilotSignedIn } from "@/lib/cookPilotSession";
import { writeAll } from "@/lib/localProjects";
import { takeSignInToSave } from "@/lib/saveIntent";
import type { PrintProject } from "@/types/recipe";

type User = { uid: string; isAnonymous: boolean } | null;
const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  account: vi.fn(async (_uid: string): Promise<unknown[]> => []),
  firebase: vi.fn(),
  auth: { user: null as unknown, tell: (_user: unknown) => {} },
}));
vi.mock("@/lib/analytics", async (original) => ({ ...(await original<typeof import("@/lib/analytics")>()), track: mocks.track }));
vi.mock("@/lib/printProjects", async (original) => ({
  ...(await original<typeof import("@/lib/printProjects")>()),
  loadPrintProjectSummaries: mocks.account,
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

const ana: User = { uid: "ana", isAnonymous: false };
const recipe = (title: string) => ({ id: title, status: "ready", recipe: { title, ingredients: [], instructions: [] } });
const shelved = (id: string, more: object = {}) =>
  ({ id, kind: "cookbook", title: id, ownerUid: "", updatedAt: Date.now(), sections: [{ id: "s", items: [recipe("Soup"), recipe("Pie")] }], ...more }) as unknown as PrintProject;
const saved = (id: string) => ({ id, kind: "cookbook", title: id, ownerUid: "ana", recipeCount: 24, coverThumbs: [], sections: [], updatedAt: Date.now() - 86_400_000 });
const card = () => screen.queryByRole("region", { name: "Pick up where you left off" });
const open = vi.fn((_page: string) => true);
const show = () => render(<PickUpWhereYouLeftOff onOpen={open} />);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  mocks.auth.user = null;
  mocks.account.mockResolvedValue([]);
  open.mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("shows a new visitor nothing, and never asks for Firebase", async () => {
  show();
  await act(async () => {});
  expect(card()).toBeNull();
  expect(mocks.firebase).not.toHaveBeenCalled();
  expect(mocks.track).not.toHaveBeenCalled();
});

it("offers a signed-out cook their latest work, to open or to keep", async () => {
  writeAll({ mine: shelved("mine"), anas: shelved("anas", { ownerUid: "ana", updatedAt: Date.now() + 1 }) });
  show();
  expect(card()!.textContent).toContain("mine");
  expect(card()!.textContent).not.toContain("anas");
  expect(mocks.firebase).not.toHaveBeenCalled();
  expect(mocks.track.mock.calls).toEqual([["pick_up_shown", { signedIn: false, cookbook: true, recipes: 2 }]]);

  // Something else is already opening: this press changes nothing.
  open.mockReturnValueOnce(false);
  fireEvent.click(screen.getByRole("button", { name: "Sign in to keep it" }));
  expect(takeSignInToSave("mine")).toBe(false);

  fireEvent.click(screen.getByRole("button", { name: "Sign in to keep it" }));
  expect(open).toHaveBeenLastCalledWith("/print?project=mine");
  expect(takeSignInToSave("mine")).toBe(true);
  expect(mocks.track).toHaveBeenLastCalledWith("pick_up_pressed", { choice: "sign_in", signedIn: false, cookbook: true });
});

it("opens without asking to sign in", () => {
  writeAll({ mine: shelved("mine") });
  show();
  fireEvent.click(screen.getByRole("link", { name: "Open cookbook" }));
  expect(open).toHaveBeenCalledWith("/print?project=mine");
  expect(takeSignInToSave("mine")).toBe(false);
});

it("offers a signed-in cook their account's latest, and takes it away when they sign out", async () => {
  rememberCookPilotSignedIn(true);
  mocks.auth.user = ana;
  mocks.account.mockResolvedValue([saved("Nana's Table")]);
  show();
  await screen.findByText("Nana's Table");
  expect(screen.getByRole("link", { name: "See all projects" }).getAttribute("href")).toBe("/projects");
  expect(screen.queryByText(/Only saved in this browser/)).toBeNull();

  act(() => mocks.auth.tell(null));
  expect(card()).toBeNull();
});

it("never shows an answer that arrives after its account has signed out", async () => {
  rememberCookPilotSignedIn(true);
  mocks.auth.user = ana;
  let answer = (_projects: unknown[]) => {};
  mocks.account.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  show();
  await waitFor(() => expect(mocks.account).toHaveBeenCalledWith("ana"));
  act(() => rememberCookPilotSignedIn(false));
  await act(async () => answer([saved("Nana's Table")]));
  expect(card()).toBeNull();
});

it.each([
  ["refused", () => Promise.reject(new Error("offline"))],
  ["never answered", () => new Promise<unknown[]>(() => {})],
])("says so and points at Projects when the account is %s", async (_case, read) => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  rememberCookPilotSignedIn(true);
  mocks.auth.user = ana;
  writeAll({ mine: shelved("mine") });
  mocks.account.mockImplementation(read);
  show();
  await waitFor(() => expect(mocks.account).toHaveBeenCalled());
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
  expect(card()!.getAttribute("aria-busy")).toBeNull();
  expect(screen.getByRole("link", { name: "See all projects" })).toBeTruthy();
  // What this browser holds isn't passed off as the latest.
  expect(screen.queryByText("mine")).toBeNull();
});
