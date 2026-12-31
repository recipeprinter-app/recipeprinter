import { describe, expect, test } from "vitest";
import { importCutShort, importCutShortMessage } from "@/lib/importCutShort";
import { MAX_PDF_TEXT_CHARS, MAX_PICTURE_PAGES, pdfReadPlan, type PdfPageContent } from "@/lib/pdfPlan";

/**
 * Until 2026-12-30 a typed PDF was read to page 12, a scan to page 4, and a
 * scanned page inside a typed PDF not at all, and nothing said so. The rule
 * here: every page is read, or counted as unread, and a count always becomes a
 * message.
 */

const typed = (n: number, length = 600): PdfPageContent => ({ text: `Page ${n}. ${"flour and salt ".repeat(60)}`.slice(0, length), picture: false });
const scanned: PdfPageContent = { text: "", picture: true };
const blank: PdfPageContent = { text: "", picture: false };
const cutOf = (plan: ReturnType<typeof pdfReadPlan>, pageCount: number) =>
  importCutShort({ pageCount, pagesRead: plan.pagesRead, picturePagesSkipped: plan.picturePagesSkipped });

describe("pdfReadPlan", () => {
  test("every page is read, or the cook is told which weren't", () => {
    const cases: Array<[string, PdfPageContent[], number, { kind: "text" | "pages"; read: number; skipped?: number; told: boolean }]> = [
      ["typed, past the old 12 pages", Array.from({ length: 30 }, (_, i) => typed(i + 1)), 30, { kind: "text", read: 30, told: false }],
      ["typed, longer than one import", Array.from({ length: 30 }, (_, i) => typed(i + 1, 900).text).map((text) => ({ text: text.repeat(3), picture: false })), 30, { kind: "text", read: 14, told: true }],
      ["scan, past the old 4 pages", Array(9).fill(scanned), 9, { kind: "pages", read: 9, told: false }],
      ["scan, longer than one import", Array(14).fill(scanned), 14, { kind: "pages", read: MAX_PICTURE_PAGES, told: true }],
      ["typed with a scanned page", [typed(1), scanned, typed(3)], 3, { kind: "pages", read: 3, told: false }],
      ["long and typed with scanned pages", [...Array.from({ length: 11 }, (_, i) => typed(i + 1)), scanned, scanned], 13, { kind: "text", read: 13, skipped: 2, told: true }],
      ["typed with a blank back page", [typed(1), blank], 2, { kind: "text", read: 2, told: false }],
      ["one page longer than an import", [{ text: "x".repeat(MAX_PDF_TEXT_CHARS + 5), picture: false }], 1, { kind: "text", read: 0, told: true }],
    ];
    for (const [name, pages, pageCount, want] of cases) {
      const plan = pdfReadPlan(pages, pageCount);
      expect([plan.kind, plan.pagesRead, plan.picturePagesSkipped], name).toEqual([want.kind, want.read, want.skipped ?? 0]);
      const cut = cutOf(plan, pageCount);
      expect(cut !== null, name).toBe(want.told);
      if (cut) expect(importCutShortMessage(cut).length, name).toBeGreaterThan(0);
    }
  });

  test("a limit never cuts a page part way, so what's read is whole recipes' lines", () => {
    const pages = Array.from({ length: 5 }, (_, i) => ({ text: `START${i} ${"a".repeat(9_500)} END${i}`, picture: false }));
    const plan = pdfReadPlan(pages, 5);
    expect(plan.kind === "text" && plan.ocrText.length).toBeLessThanOrEqual(MAX_PDF_TEXT_CHARS);
    expect(plan.kind === "text" && (plan.ocrText.match(/START/g) ?? []).length).toBe(plan.pagesRead);
    expect(plan.kind === "text" && (plan.ocrText.match(/END/g) ?? []).length).toBe(plan.pagesRead);
  });
});
