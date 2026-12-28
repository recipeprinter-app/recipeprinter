// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PrinterWorkspace } from "@/components/PrinterWorkspace";
import { rememberCookPilotSignedIn } from "@/lib/cookPilotSession";
import { readMeta } from "@/lib/project";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  stash: vi.fn(async (_payload: unknown) => true),
  refuse: vi.fn(async () => false),
  cookbooks: vi.fn(async (): Promise<unknown[]> => []),
}));
vi.mock("@/lib/myCookbooks", () => ({ loadMyCookbooks: mocks.cookbooks }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/pendingImport", async (original) => ({
  ...(await original<typeof import("@/lib/pendingImport")>()),
  stashPendingImport: mocks.stash,
}));
vi.mock("@/lib/importMeter", async (original) => ({
  ...(await original<typeof import("@/lib/importMeter")>()),
  refuseImportIfSpent: mocks.refuse,
}));
vi.mock("@/lib/nextPaint", () => ({ nextPaint: async () => {} }));

const LINK = "https://www.plainchicken.com/million-dollar-chicken-casserole/";

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  mocks.refuse.mockResolvedValue(false);
  mocks.cookbooks.mockResolvedValue([]);
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

// Pasting starts the import, and a cook used to pressing the button after it
// still will. That press must not hand the recipe over a second time.
it("hands a pasted link over once, even when the button is pressed too", async () => {
  render(<PrinterWorkspace />);
  const field = screen.getByPlaceholderText("Paste a recipe link");
  fireEvent.input(field, { target: { value: LINK }, inputType: "insertFromPaste" });
  fireEvent.submit(field.closest("form")!);
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/print"));
  fireEvent.submit(field.closest("form")!);
  await act(async () => {});
  expect(mocks.stash.mock.calls).toEqual([[{ kind: "url", url: LINK }]]);
  expect(mocks.push).toHaveBeenCalledTimes(1);
});

// With no free imports left the upgrade dialog opens over this page. The photo
// button was left spinning behind it for good.
it("is ready to go again after an import is refused, whatever was added", async () => {
  mocks.refuse.mockResolvedValue(true);
  const { container } = render(<PrinterWorkspace />);
  const busy = () => container.querySelector('[aria-busy="true"]');

  const field = screen.getByPlaceholderText("Paste a recipe link");
  fireEvent.input(field, { target: { value: LINK }, inputType: "insertFromPaste" });
  await waitFor(() => expect(mocks.refuse).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(busy()).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: "Photo" }));
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["photo"], "page.jpg", { type: "image/jpeg" })] },
  });
  await waitFor(() => expect(mocks.refuse).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(busy()).toBeNull());
  expect(mocks.stash).not.toHaveBeenCalled();

  // Pressing again tries again rather than being ignored.
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(mocks.refuse).toHaveBeenCalledTimes(3));
});

/* Someone with cookbooks usually comes back to add one more recipe to one, so
   they are asked which. Nobody else is ever asked (Amelia, 2026-12-28). */
const BOOKS = [
  { id: "nana", kind: "cookbook", title: "Nana's Table", recipeCount: 12, coverThumbs: [], updatedAt: 2 },
  { id: "summer", kind: "cookbook", title: "Summer", recipeCount: 1, coverThumbs: [], updatedAt: 1 },
];
const question = () => screen.queryByRole("dialog", { name: "Add to which cookbook?" });
function pasteLink() {
  render(<PrinterWorkspace />);
  fireEvent.input(screen.getByPlaceholderText("Paste a recipe link"), { target: { value: LINK }, inputType: "insertFromPaste" });
}

it.each([
  ["signed out", false, async () => BOOKS],
  ["signed in with no cookbooks", true, async () => []],
  ["signed in, when their cookbooks can't be read", true, async () => Promise.reject(new Error("offline"))],
])("never asks for a cookbook: %s", async (_who, signedIn, cookbooks) => {
  rememberCookPilotSignedIn(signedIn);
  mocks.cookbooks.mockImplementation(cookbooks);
  pasteLink();
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/print"));
  expect(question()).toBeNull();
  expect(mocks.stash.mock.calls).toEqual([[{ kind: "url", url: LINK }]]);
  if (!signedIn) expect(mocks.cookbooks).not.toHaveBeenCalled();
});

it.each([
  ["Create a new cookbook", { kind: "url", url: LINK }, "/print", true],
  ["Summer", { kind: "url", url: LINK, intoProject: "summer" }, "/print?project=summer", false],
  ["Print as a recipe card instead", { kind: "url", url: LINK }, "/print", false],
])("asks a cook with cookbooks which one, and takes the recipe there: %s", async (row, payload, page, newBook) => {
  rememberCookPilotSignedIn(true);
  mocks.cookbooks.mockResolvedValue(BOOKS);
  pasteLink();
  await waitFor(() => expect(question()).not.toBeNull());
  expect(mocks.stash).not.toHaveBeenCalled();
  // A new one is offered first.
  const rows = [...question()!.querySelectorAll("li")].map((li) => li.textContent);
  expect(rows[0]).toContain("Create a new cookbook");
  expect(rows).toHaveLength(BOOKS.length + 1);

  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${row}`) }));
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(page));
  expect(mocks.stash.mock.calls).toEqual([[payload]]);
  expect(Boolean(readMeta().cookbookIntent)).toBe(newBook);
});

it("keeps the recipe in the box when the question is closed, ready to go again", async () => {
  rememberCookPilotSignedIn(true);
  mocks.cookbooks.mockResolvedValue(BOOKS);
  pasteLink();
  await waitFor(() => expect(question()).not.toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(question()).toBeNull());
  expect(mocks.push).not.toHaveBeenCalled();
  const field = screen.getByPlaceholderText<HTMLInputElement>("Paste a recipe link");
  expect(field.value).toBe(LINK);
  fireEvent.submit(field.closest("form")!);
  await waitFor(() => expect(question()).not.toBeNull());
});
