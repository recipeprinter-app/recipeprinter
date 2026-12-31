// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushQueueWrites, useQueue } from "@/lib/queue";
import type { PdfImportInput } from "@/lib/pdfImport";

/**
 * An import that lands but left some of its source unread says so, once, and
 * records it. Until 2026-12-30 a long PDF lost its later pages in silence.
 * The parser module is the real one; only the network and pdf.js are mocks.
 */
const { callable, track, readPdf } = vi.hoisted(() => ({ callable: vi.fn(), track: vi.fn(), readPdf: vi.fn() }));
vi.mock("firebase/functions", () => ({
  httpsCallable: (_fns: unknown, name: string) => (data: unknown) => callable(name, data),
}));
vi.mock("@/lib/firebase/functions", () => ({ getFns: () => ({}) }));
vi.mock("@/lib/analytics", () => ({ track, truncateReason: (e: unknown) => String(e) }));
vi.mock("@/lib/failedImportCapture", () => ({ captureFailedImportImages: vi.fn(() => null), recordFailedImport: vi.fn() }));
vi.mock("@/lib/pdfImport", () => ({ readPdfForImport: readPdf, isPdf: () => true }));

const recipe = (title: string) => ({
  title,
  ingredientSections: [{ title: null, ingredients: [{ name: "flour", amount: "2", unit: "cups" }] }],
  instructionSections: [{ title: null, instructions: ["Mix it well.", "Bake it for an hour."] }],
});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  callable.mockReset();
  track.mockReset();
});
afterEach(() => {
  flushQueueWrites();
  cleanup();
});

async function importPdf(input: PdfImportInput, answer: Record<string, unknown>) {
  readPdf.mockResolvedValue(input);
  callable.mockImplementation((name: string) =>
    Promise.resolve({ data: name === "parseRecipeFromImages" ? { ...recipe("Bread"), ...answer } : { mode: "off", allowed: true, ok: true } }),
  );
  const said = vi.fn();
  const { result } = renderHook(() => useQueue());
  act(() => result.current.configureImportGates({ singleRecipeOnly: false, clientPro: true, onImportCutShort: said }));
  await act(async () => {
    result.current.addImageFiles([new File(["%PDF"], "book.pdf", { type: "application/pdf" })], "book.pdf");
    await vi.waitFor(() => expect(track.mock.calls.some(([event]) => event === "recipe_imported")).toBe(true));
  });
  const imported = track.mock.calls.find(([event]) => event === "recipe_imported")?.[1] as Record<string, unknown>;
  return { said, imported };
}

test("a cut import says so once and records it, and a whole one says nothing", async () => {
  const text = { kind: "text" as const, ocrText: "Bread", pageCount: 30, pagesRead: 14, picturePagesSkipped: 0 };
  const cases: Array<[string, PdfImportInput, Record<string, unknown>, Record<string, unknown> | null]> = [
    ["pages past the limit", text, {}, { pagesRead: 14 }],
    ["pictures passed over", { ...text, pagesRead: 30, picturePagesSkipped: 2 }, {}, { picturePagesSkipped: 2 }],
    ["the parser stopped early", { ...text, pagesRead: 30 }, { incomplete: true }, { readingCutShort: true }],
    ["read whole", { ...text, pagesRead: 30 }, {}, null],
  ];
  for (const [name, input, answer, recorded] of cases) {
    track.mockReset();
    const { said, imported } = await importPdf(input, answer);
    expect(said, name).toHaveBeenCalledTimes(recorded ? 1 : 0);
    if (recorded) {
      expect(said.mock.calls[0][0], name).toMatchObject(recorded);
      expect(imported, name).toMatchObject(recorded);
    } else {
      expect(Object.keys(imported).filter((key) => ["pagesRead", "picturePagesSkipped", "readingCutShort"].includes(key)), name).toEqual([]);
    }
    cleanup();
  }
});
