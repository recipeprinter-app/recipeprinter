// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeoCapture } from "@/components/seo/SeoCapture";
import { SEO_LANDING_PAGES, seoCaptureProps, startsCookbook } from "@/lib/seoLandingPages";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  stash: vi.fn(async (_payload: unknown) => true),
  refuse: vi.fn(async () => false),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, prefetch: vi.fn() }),
}));
vi.mock("@/lib/pendingImport", async (original) => ({
  ...(await original<typeof import("@/lib/pendingImport")>()),
  stashPendingImport: mocks.stash,
}));
vi.mock("@/lib/importMeter", async (original) => ({
  ...(await original<typeof import("@/lib/importMeter")>()),
  refuseImportIfSpent: mocks.refuse,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/**
 * Visitors arrived on a link-only page holding a recipe to type out, met
 * "That doesn't look like a valid URL." with no other box in sight, and left.
 * A page may open on its own source, but every source has to be one tap away.
 */
describe("SEO capture", () => {
  // The recipe card page opened a full page: its promise was never handed over.
  it("hands /print what the page promised, with the recipe", async () => {
    const card = SEO_LANDING_PAGES.find((page) => page.slug === "recipe-card-printer")!;
    render(<SeoCapture {...seoCaptureProps(card)} />);
    fireEvent.input(screen.getByRole("textbox"), {
      target: { value: "https://www.plainchicken.com/million-dollar-chicken-casserole/" },
      inputType: "insertFromPaste",
    });
    await waitFor(() => expect(mocks.stash).toHaveBeenCalledWith(expect.objectContaining({ kind: "url", opensAs: "card" })));
  });

  it("offers every import source on every page", () => {
    const pages = SEO_LANDING_PAGES.filter((page) => !startsCookbook(page) && !page.cta);
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      render(<SeoCapture {...seoCaptureProps(page)} />);
      // A page that leads with one app's export (Paprika) offers the other
      // sources as text buttons under it instead of a tab row.
      if (page.importPrimarySource) {
        for (const name of ["Link", "Photo", "Text"]) {
          expect(screen.queryByRole("button", { name }), `${page.slug}: ${name}`).not.toBeNull();
        }
        cleanup();
        continue;
      }
      const toggle = screen.queryByRole("group", { name: "Import source" });
      const tabs = toggle ? within(toggle).getAllByRole("button").map((tab) => tab.textContent?.trim()) : [];
      expect(tabs.sort(), page.slug).toEqual(["Apps", "Link", "Photo", "Text"]);
      cleanup();
    }
  });

  // Same as the home page. What counts as a paste is ImportPanel's own test;
  // this is that these pages ask for it, and hand the recipe over only once.
  it("starts a pasted link or chosen photos on its own, once, and again after a refusal", async () => {
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
    const props = (slug: string) => seoCaptureProps(SEO_LANDING_PAGES.find((page) => page.slug === slug)!);
    const link = "https://www.plainchicken.com/million-dollar-chicken-casserole/";
    const paste = (field: HTMLElement) =>
      fireEvent.input(field, { target: { value: link }, inputType: "insertFromPaste" });

    render(<SeoCapture {...props("print-instagram-recipes")} />);
    const field = screen.getByRole("textbox");
    paste(field);
    fireEvent.submit(field.closest("form")!);
    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    fireEvent.submit(field.closest("form")!);
    await act(async () => {});
    expect(mocks.stash.mock.calls).toEqual([[{ kind: "url", url: link, opensAs: "page" }]]);
    cleanup();
    vi.clearAllMocks();

    const { container } = render(<SeoCapture {...props("print-recipe-from-photo")} />);
    const front = new File(["front"], "front.jpg", { type: "image/jpeg" });
    const back = new File(["back"], "back.jpg", { type: "image/jpeg" });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [front, back] } });
    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    expect(mocks.stash.mock.calls).toEqual([[expect.objectContaining({ kind: "imageFiles", files: [front, back] })]]);
    cleanup();
    vi.clearAllMocks();

    mocks.refuse.mockResolvedValueOnce(true);
    render(<SeoCapture {...props("print-instagram-recipes")} />);
    paste(screen.getByRole("textbox"));
    await waitFor(() => expect(mocks.refuse).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(mocks.stash).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("textbox").closest("form")!);
    await waitFor(() => expect(mocks.stash).toHaveBeenCalledTimes(1));
  });
});
