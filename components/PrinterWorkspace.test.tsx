// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HomeKindProvider, HomeKindTabs } from "@/components/HomeKind";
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
  // jsdom has none, and the tabs measure their underline with one.
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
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
  // The photo is still there to use, and so is the link.
  expect(container.querySelectorAll('img[src="blob:photo"]')).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Link" }));
  expect((screen.getByPlaceholderText("Paste a recipe link") as HTMLInputElement).value).toBe(LINK);

  // A pasted recipe was wiped as the dialog opened over it (2026-12-30).
  const recipe = "Soup\n1 onion\nBoil it for an hour.";
  fireEvent.click(screen.getByRole("button", { name: "Text" }));
  fireEvent.change(container.querySelector("textarea")!, { target: { value: recipe } });
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(mocks.refuse).toHaveBeenCalledTimes(4));
  expect(container.querySelector("textarea")!.value).toBe(recipe);
});

/* "Which cookbook?" belongs to the Cookbook tab alone. It used to interrupt
   people printing a recipe, because they happened to have a cookbook
   (Amelia, 2026-12-30). */
const BOOKS = [
  { id: "nana", kind: "cookbook", title: "Nana's Table", recipeCount: 12, coverThumbs: [], updatedAt: 2 },
  { id: "summer", kind: "cookbook", title: "Summer", recipeCount: 1, coverThumbs: [], updatedAt: 1 },
];
const question = () => screen.queryByRole("dialog", { name: "Which cookbook?" });

it.each(["link", "text", "photo"])("never asks someone with cookbooks on the Print recipes tab: %s", async (source) => {
  rememberCookPilotSignedIn(true);
  mocks.cookbooks.mockResolvedValue(BOOKS);
  const { container } = render(<PrinterWorkspace />);
  if (source === "link") {
    fireEvent.input(screen.getByPlaceholderText("Paste a recipe link"), { target: { value: LINK }, inputType: "insertFromPaste" });
  } else if (source === "photo") {
    fireEvent.click(screen.getByRole("button", { name: "Photo" }));
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["photo"], "page.jpg", { type: "image/jpeg" })] },
    });
  } else {
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
    fireEvent.change(container.querySelector("textarea")!, { target: { value: "Soup\n1 onion\nBoil it." } });
    fireEvent.submit(container.querySelector("form")!);
  }
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/print"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mocks.stash).toHaveBeenCalledTimes(1);
  expect(mocks.cookbooks).not.toHaveBeenCalled();
});

/** The Cookbook tab, with its one button pressed. */
function startACookbook() {
  render(
    <HomeKindProvider>
      <HomeKindTabs />
      <PrinterWorkspace />
    </HomeKindProvider>,
  );
  fireEvent.click(screen.getByRole("tab", { name: "Make a cookbook" }));
  fireEvent.click(screen.getByRole("button", { name: "Start a cookbook" }));
}

it.each([
  ["signed out", false, async () => BOOKS],
  ["signed in with no cookbooks", true, async () => []],
  ["signed in, when their cookbooks can't be read", true, async () => Promise.reject(new Error("offline"))],
])("starts a cookbook without asking: %s", async (_who, signedIn, cookbooks) => {
  rememberCookPilotSignedIn(signedIn);
  mocks.cookbooks.mockImplementation(cookbooks);
  startACookbook();
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/print"));
  expect(question()).toBeNull();
  expect(readMeta().cookbookIntent).toBe(true);
  if (!signedIn) expect(mocks.cookbooks).not.toHaveBeenCalled();
});

it.each([
  ["Create a new cookbook", "/print", true],
  ["Summer", "/print?project=summer", false],
])("asks a cook with cookbooks which one on the Cookbook tab: %s", async (row, page, newBook) => {
  rememberCookPilotSignedIn(true);
  mocks.cookbooks.mockResolvedValue(BOOKS);
  startACookbook();
  await waitFor(() => expect(question()).not.toBeNull());
  expect(mocks.push).not.toHaveBeenCalled();
  const rows = [...question()!.querySelectorAll("li")].map((li) => li.textContent);
  expect(rows[0]).toContain("Create a new cookbook");
  expect(rows).toHaveLength(BOOKS.length + 1);

  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${row}`) }));
  await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(page));
  // Opening a book they have adds nothing to it.
  expect(mocks.stash.mock.calls).toEqual(newBook ? [[{ kind: "empty" }]] : []);
  expect(Boolean(readMeta().cookbookIntent)).toBe(newBook);
});

it("is ready to go again after the question is closed", async () => {
  rememberCookPilotSignedIn(true);
  mocks.cookbooks.mockResolvedValue(BOOKS);
  startACookbook();
  await waitFor(() => expect(question()).not.toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await waitFor(() => expect(question()).toBeNull());
  expect(mocks.push).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Start a cookbook" }));
  await waitFor(() => expect(question()).not.toBeNull());
});
