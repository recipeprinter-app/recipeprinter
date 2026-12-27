// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PrinterWorkspace } from "@/components/PrinterWorkspace";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  stash: vi.fn(async (_payload: unknown) => true),
  refuse: vi.fn(async () => false),
}));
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
