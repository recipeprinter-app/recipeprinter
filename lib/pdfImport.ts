// ─────────────────────────────────────────────────────────────────────────────
// PDF import: turns a PDF into what CookPilot's photo parser already reads.
//
// This is not a parser. CookPilot does all the reading (see CLAUDE.md). A PDF
// arrives here in one of two shapes, and each goes to `parseRecipeFromImages`
// the way it already accepts input:
//
// - A PDF with real text in it (a saved web page, an exported recipe, a typed
//   document) sends that text as `ocrText`. CookPilot starts at its
//   deterministic text parser, so there is no OCR or vision call: faster and
//   cheaper than a photo, and nothing is misread.
// - A scanned PDF (pages that are pictures) is rendered page by page to JPEGs,
//   sized like a photo import, and goes down the photo path.
//
// pdf.js is loaded only when someone picks a PDF. The legacy build carries
// polyfills (Promise.withResolvers and friends) for browsers older than the
// modern build supports; a browser that still can't load it gets a message,
// not a broken page.
//
// Browser-only.
// ─────────────────────────────────────────────────────────────────────────────

import { ImportError } from "@/lib/parser";
import { MAX_PDF_PAGES, MAX_PDF_TEXT_CHARS, pdfReadPlan, type PdfPageContent } from "@/lib/pdfPlan";
import { pdfLines } from "@/lib/pdfText";
import type { ImportFailureCode } from "@/types/recipe";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
type PdfLoadingTask = ReturnType<PdfJs["getDocument"]>;
type PdfDocument = Awaited<PdfLoadingTask["promise"]>;
type PdfPage = Awaited<ReturnType<PdfDocument["getPage"]>>;

/** Shared with /api/pdf-link, so a linked PDF and a chosen one have one size cap. */
export { MAX_PDF_FILE_BYTES } from "@/lib/pdfLink";
/** Same long edge and quality as a photo import (lib/imageImport), for the same reason: legible body text. */
const PAGE_LONG_EDGE = 2048;
const PREVIEW_LONG_EDGE = 640;
const JPEG_QUALITY = 0.82;

export function isPdf(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/**
 * The PDF behind a link, fetched by /api/pdf-link (the browser can't fetch
 * another site's file). Read from there exactly as a chosen PDF is.
 */
export async function fetchLinkedPdf(url: string): Promise<File> {
  let response: Response;
  try {
    response = await fetch("/api/pdf-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new ImportError(
      "The connection dropped before we got the PDF. Check your signal and try again.",
      "network",
    );
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown; failure?: unknown } | null;
    throw new ImportError(
      typeof body?.error === "string"
        ? body.error
        : "We couldn't open the PDF from that link. Download it, then choose it in the Photo tab.",
      typeof body?.failure === "string" ? (body.failure as ImportFailureCode) : "unknown",
      { errorDetail: `pdf-link ${response.status}` },
    );
  }
  const blob = await response.blob();
  return new File([blob], "linked.pdf", { type: "application/pdf" });
}

export type PdfImportInput =
  | ({ kind: "text"; ocrText: string; preview?: string } & PdfPagesRead)
  | ({ kind: "pages"; images: string[] } & PdfPagesRead);

/** What was read of it, against what there is (lib/importCutShort). */
type PdfPagesRead = { pageCount: number; pagesRead: number; picturePagesSkipped: number };

let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    // Written as `new Worker(new URL(...))` so webpack bundles the worker as
    // a module chunk of its own. A bare `new URL(...)` workerSrc emits the
    // file as a plain asset, which Next's minifier then fails to parse.
    // One worker serves every PDF for the life of the page.
    pdfjs.GlobalWorkerOptions.workerPort ??= new Worker(
      new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url),
      { type: "module" },
    );
    return pdfjs;
  });
  // A failed load (offline, or a browser that can't parse the bundle) may
  // succeed on the next pick, so it isn't remembered.
  pdfjsPromise.catch(() => {
    pdfjsPromise = null;
  });
  return pdfjsPromise;
}

async function pageContent(page: PdfPage, ops: PdfJs["OPS"]): Promise<PdfPageContent> {
  const content = await page.getTextContent();
  const text = pdfLines(content.items.filter((item) => "str" in item));
  // Whether it's a picture matters only for a page with no writing we can take.
  if (text.replace(/\s/g, "").length > 0) return { text, picture: false };
  const drawn = new Set((await page.getOperatorList()).fnArray);
  const picture = [ops.paintImageXObject, ops.paintInlineImageXObject, ops.paintImageMaskXObject].some((op) => drawn.has(op));
  return { text, picture };
}

async function renderPage(page: PdfPage, longEdge: number): Promise<string> {
  const base = page.getViewport({ scale: 1 });
  const scale = longEdge / Math.max(base.width, base.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvas, viewport, background: "#ffffff" }).promise;
  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

async function openPdf(file: File): Promise<{ doc: PdfDocument; task: PdfLoadingTask; ops: PdfJs["OPS"] }> {
  let pdfjs: PdfJs;
  try {
    pdfjs = await loadPdfJs();
  } catch {
    throw new ImportError(
      "This browser can't open PDFs here. Try a screenshot of the recipe, or update your browser.",
      "decode_failed",
    );
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    return { doc: await task.promise, task, ops: pdfjs.OPS };
  } catch (err) {
    void task.destroy();
    if (err instanceof Error && err.name === "PasswordException") {
      throw new ImportError(
        "That PDF is password protected. Open it, save a copy without the password, then choose that.",
        "decode_failed",
      );
    }
    throw new ImportError("We couldn't open that PDF. Try saving it again, or use a screenshot of the recipe.", "decode_failed");
  }
}

/**
 * Reads a PDF into the input CookPilot's photo parser takes: its text when it
 * has some, otherwise its pages as photos (lib/pdfPlan). `onPreview` gets a small image
 * of page one as soon as there is one, for the import placeholder.
 */
export async function readPdfForImport(
  file: File,
  onPreview?: (dataUrl: string) => void,
): Promise<PdfImportInput> {
  const { doc, task, ops } = await openPdf(file);
  try {
    const first = await doc.getPage(1);
    const preview = onPreview ? await renderPage(first, PREVIEW_LONG_EDGE).catch(() => undefined) : undefined;
    if (preview) onPreview?.(preview);

    const contents: PdfPageContent[] = [];
    let chars = 0;
    // One page past the limit is enough to know it was reached.
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PDF_PAGES) && chars <= MAX_PDF_TEXT_CHARS; n += 1) {
      const content = await pageContent(n === 1 ? first : await doc.getPage(n), ops);
      contents.push(content);
      chars += content.text.length;
    }
    const plan = pdfReadPlan(contents, doc.numPages);
    const read = { pageCount: doc.numPages, pagesRead: plan.pagesRead, picturePagesSkipped: plan.picturePagesSkipped };
    if (plan.kind === "text") return { kind: "text", ocrText: plan.ocrText, preview, ...read };

    const images: string[] = [];
    for (const n of plan.pages) images.push(await renderPage(n === 1 ? first : await doc.getPage(n), PAGE_LONG_EDGE));
    return { kind: "pages", images, ...read };
  } catch (err) {
    if (err instanceof ImportError) throw err;
    throw new ImportError("We couldn't read that PDF. Try saving it again, or use a screenshot of the recipe.", "decode_failed");
  } finally {
    // Ends the document and its worker.
    void task.destroy();
  }
}
