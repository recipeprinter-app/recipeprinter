// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME_LOOK } from "@/lib/themeLooks";
import type { QueueItem } from "@/types/recipe";

const { prepareCookbookPages, prepareCookbookCover, downloadCards, setToastMessage, showErrorToast, dispatchExport, job, dialog } = vi.hoisted(() => ({
  showErrorToast: vi.fn(),
  prepareCookbookCover: vi.fn(),
  dialog: { showCookbookPrintDialog: true, setShowCookbookPrintDialog: vi.fn() },
  downloadCards: vi.fn(async () => ({ skippedPhotos: [] as string[] })),
  setToastMessage: vi.fn(),
  prepareCookbookPages: vi.fn(async (): Promise<Record<string, unknown>> => ({
    project: {},
    preset: "us-letter",
    file: { name: "book.pdf", downloadUrl: "https://example.test/book.pdf", role: "pages" },
    pageCount: 4,
    coversInline: true,
  })),
  dispatchExport: vi.fn(),
  job: { items: [] as unknown[] },
}));

vi.mock("@/lib/cookbookPdfExport", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/cookbookPdfExport")>()),
  prepareCookbookPages,
  prepareCookbookCover,
  downloadPreparedFile: vi.fn(),
}));
vi.mock("@/lib/cardExport", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/cardExport")>()),
  downloadCards,
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

vi.mock("@/app/print/state/stores", () => ({
  usePrintOutputStore: () => ({ cardDownloadBusy: false, setCardDownloadBusy: vi.fn() }),
  useCookbookExportStore: () => ({ dispatchExport }),
  useBookSettingsStore: () => ({ themeLook: DEFAULT_THEME_LOOK }),
  usePrintJobStore: () => ({ items: job.items }),
  useProjectMetaStore: () => ({
    meta: { sections: [], cover: { title: "Grandma's Kitchen" } },
    setCookbookPreset: vi.fn(),
    updateSection: vi.fn(),
  }),
  useToastStore: () => ({ setToastTone: vi.fn(), setToastMessage, showErrorToast }),
  usePageDialogsStore: () => ({ ...dialog }),
}));

import { useExportActions } from "@/app/print/features/print-button/useExportActions";
import { markImageAvailable, markImageUnavailable } from "@/lib/imageFailure";
import type { PageSheet } from "@/lib/usePrintSheets";

const RECIPE = { id: "r1", url: "", status: "ready", recipe: { title: "Soup", ingredients: ["water"], instructions: [] } } as unknown as QueueItem;

function exportActions(sheets: PageSheet[] = []) {
  return renderHook(() =>
    useExportActions({
      proLocked: false,
      proLockFeature: () => "theme",
      openProUpgradeDialog: vi.fn(),
      choosePrintPrimary: vi.fn(),
      sections: [],
      currentLayoutSettings: () => ({
        cardSize: "letter",
        template: "bistro",
        doubleSided: false,
        showPhoto: true,
        showSourceUrl: true,
        showCutLines: false,
        showDescription: true,
      }),
      revenueCatUserId: null,
      browserHasPro: false,
      printBusy: false,
      sheets,
      cookbookAccessReady: async () => true,
      cookbookProjectId: "book-1",
      cookPilotUser: null,
      downloadsEveryBook: true,
    }),
  );
}

/**
 * A cook with no photo on the page was told the recipe "downloaded without its
 * photo" (Amelia, 2026-12-27). The photo was switched off, or had already
 * failed on screen, so nothing was missing from the file. Only a photo the
 * pages show is worth mentioning, on cards and in a cookbook.
 */
describe("the message about photos left out of a download", () => {
  const PHOTO = "https://blocked.example/soup.jpg";
  const recipePage = (showPhoto: boolean) =>
    [{ id: "p1", slots: [{ kind: "recipe", recipeId: "r1", recipe: { title: " Soup ", image: PHOTO }, showPhoto }] }] as unknown as PageSheet[];
  const facingPhoto = [
    { id: "p1", slots: [{ kind: "image", recipeId: "r1", label: "Soup", imageUrl: PHOTO }] },
  ] as unknown as PageSheet[];
  const cover = (config: object) =>
    [{ id: "c", slots: [{ kind: "cover", id: "front", side: "front", cover: config }] }] as unknown as PageSheet[];
  const chapter = (cardPhotoMode: string) =>
    [{ id: "d", slots: [{ kind: "divider", id: "s1", title: "Mains", cardPhotoMode, cardPhotoUrl: PHOTO }] }] as unknown as PageSheet[];

  async function told(as: "cards" | "cookbook", sheets: PageSheet[]) {
    setToastMessage.mockClear();
    job.items = [RECIPE];
    downloadCards.mockResolvedValueOnce({ skippedPhotos: ["Soup"] });
    prepareCookbookPages.mockResolvedValueOnce({
      project: {},
      preset: "us-letter",
      file: { name: "book.pdf", downloadUrl: "https://example.test/book.pdf", role: "pages" },
      pageCount: 4,
      coversInline: true,
      skippedPhotos: { count: 1, urls: [PHOTO], recipeTitles: ["Soup"], reasons: ["unknown"] },
    });
    const { result } = exportActions(sheets);
    await act(() => (as === "cards" ? result.current.handleDownloadCards("pdf") : result.current.exportCookbookAs("us-letter")));
    return setToastMessage.mock.calls.length > 0;
  }

  it("shows only for a photo the pages show", async () => {
    for (const as of ["cards", "cookbook"] as const) {
      expect(await told(as, recipePage(true)), `${as}: on the page`).toBe(true);
      expect(await told(as, recipePage(false)), `${as}: switched off`).toBe(false);

      const image = document.createElement("img");
      image.src = PHOTO;
      markImageUnavailable(image);
      expect(await told(as, recipePage(true)), `${as}: already missing on screen`).toBe(false);
      markImageAvailable(image);
      expect(await told(as, recipePage(true)), `${as}: loaded after all`).toBe(true);
    }
    for (const [what, sheets, shown] of [
      ["a full-page photo", facingPhoto, true],
      ["a cover photo", cover({ imageUrl: PHOTO }), true],
      ["a cover set to words only", cover({ imageUrl: PHOTO, layout: "typographic" }), false],
      ["a cover that is the cook's own page", cover({ imageUrl: PHOTO, pageType: "image", pageImageUrl: "mine.jpg" }), false],
      ["a chapter photo", chapter("photo"), true],
      ["a chapter with its photo off", chapter("none"), false],
      ["a photo on no page", [], false],
    ] as [string, PageSheet[], boolean][]) {
      expect(await told("cookbook", sheets), what).toBe(shown);
    }
  });
});

/**
 * A cookbook downloads whatever it holds. A book with no recipes yet is its
 * cover and front pages, and Download in the print dialog used to do nothing
 * at all for one: no file, no error (Amelia, 2026-12-11).
 */
describe("downloading a cookbook", () => {
  it.each([
    { what: "with no recipes yet", queue: [] as QueueItem[] },
    { what: "with recipes", queue: [RECIPE] },
  ])("renders the book $what", async ({ queue }) => {
    job.items = queue;
    prepareCookbookPages.mockClear();
    const { result } = exportActions();
    await act(() => result.current.exportCookbookAs("us-letter"));
    expect(prepareCookbookPages).toHaveBeenCalledTimes(1);
  });
});

/**
 * The dialog shows why a download failed. Closed while the file was being made, nothing did: the
 * cook was left waiting for a file that wasn't coming (2026-12-31).
 */
describe("a cookbook download that fails", () => {
  const COVER_PENDING = {
    project: {}, preset: "us-letter", pageCount: 4, coversInline: true,
    file: { name: "book.pdf", downloadUrl: "https://example.test/book.pdf", role: "pages" },
  };

  for (const part of ["pages", "cover"] as const) {
    it(`says so on the page when the dialog was closed meanwhile: ${part}`, async () => {
      for (const closedMeanwhile of [false, true]) {
        showErrorToast.mockClear();
        dialog.setShowCookbookPrintDialog.mockClear();
        dialog.showCookbookPrintDialog = true;
        job.items = [RECIPE];
        let fail = (_: Error) => {};
        const failing = () => new Promise<never>((_, reject) => { fail = reject; });
        if (part === "pages") prepareCookbookPages.mockReset().mockImplementationOnce(failing);
        else prepareCookbookCover.mockImplementationOnce(failing);

        const { result, rerender } = exportActions();
        let done: Promise<void> = Promise.resolve();
        await act(async () => {
          done = part === "pages"
            ? result.current.exportCookbookAs("us-letter")
            : result.current.renderCookbookCover(COVER_PENDING as unknown as Parameters<typeof result.current.renderCookbookCover>[0]);
          await Promise.resolve();
        });
        if (closedMeanwhile) {
          dialog.showCookbookPrintDialog = false;
          rerender();
        }
        await act(async () => {
          await new Promise((next) => setTimeout(next, 0));
          fail(new Error("502"));
          await done;
        });
        expect(showErrorToast.mock.calls.length, closedMeanwhile ? "closed" : "still open").toBe(closedMeanwhile ? 1 : 0);
        // Its action opens the dialog, where the choices and the reason still are.
        showErrorToast.mock.calls[0]?.[1].run();
        expect(dialog.setShowCookbookPrintDialog.mock.calls).toEqual(closedMeanwhile ? [[true]] : []);
      }
    });
  }
});
