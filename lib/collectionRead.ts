import type { PhotoCrop } from "@/components/PhotoCropEditor";
import type { SubmissionMethod } from "@/lib/book/collection";
import type { Recipe } from "@/types/recipe";

/**
 * Reads what a contributor gave, with the readers every import uses
 * (lib/parser, lib/pdfImport), under an import id their collection reserved
 * (`reserveCollectionRead`). The print queue does the same around its own
 * cards, meter and debug capture, none of which a contributor has.
 *
 * `photos` are what goes to the organizer beside the recipe: the pictures of
 * it, or a scanned PDF's pages. They come back even when the reading fails, so
 * the recipe can be typed in with them attached.
 */
export type GuestSource = { kind: "url"; url: string } | { kind: "text"; text: string } | { kind: "files"; files: File[] };

export interface GuestRead {
  recipes: Recipe[];
  photos: string[];
}

export function methodOf(source: GuestSource): SubmissionMethod {
  return source.kind === "files" ? "photo" : source.kind;
}

async function readPdf(file: File, importId: string): Promise<GuestRead> {
  const [{ readPdfForImport }, { parseImages }] = await Promise.all([import("@/lib/pdfImport"), import("@/lib/parser")]);
  const input = await readPdfForImport(file);
  const options = { forCookbook: true, fromPdf: true, importId };
  if (input.kind === "text") {
    return { recipes: await parseImages([], { ...options, ocrText: input.ocrText }).catch(() => []), photos: [] };
  }
  return { recipes: await parseImages(input.images, options).catch(() => []), photos: input.images };
}

/** The recipes found, none when it couldn't be read. Never throws. */
export async function readForCollection(source: GuestSource, importId: string): Promise<GuestRead> {
  try {
    const { parseImages, parseText, parseUrlAll, ImportError } = await import("@/lib/parser");
    if (source.kind === "text") return { recipes: [await parseText(source.text, { importId })], photos: [] };
    if (source.kind === "url") {
      const { fetchLinkedPdf } = await import("@/lib/pdfImport");
      const { looksLikePdfLink, PDF_LINK_REASON } = await import("@/lib/pdfLink");
      if (looksLikePdfLink(source.url)) return await readPdf(await fetchLinkedPdf(source.url), importId);
      try {
        return { recipes: await parseUrlAll(source.url, { importId }), photos: [] };
      } catch (err) {
        if (!(err instanceof ImportError) || err.meta?.cookPilotReason !== PDF_LINK_REASON) throw err;
        return await readPdf(await fetchLinkedPdf(source.url), importId);
      }
    }
    const { isPdf } = await import("@/lib/pdfImport");
    const pdf = source.files.find(isPdf);
    if (pdf) return await readPdf(pdf, importId);
    const { prepareImageDataUrls } = await import("@/lib/imageImport");
    const photos = await prepareImageDataUrls(source.files);
    return { recipes: await parseImages(photos, { forCookbook: true, importId }).catch(() => []), photos };
  } catch {
    return { recipes: [], photos: [] };
  }
}

/** A Paprika recipe's own photo as one that can be sent. None if it has none, or it can't be read. */
export async function sendablePhoto(blobUrl: string | undefined): Promise<string[]> {
  if (!blobUrl?.startsWith("blob:")) return [];
  try {
    const [blob, { prepareImageDataUrls }] = await Promise.all([
      fetch(blobUrl).then((response) => response.blob()),
      import("@/lib/imageImport"),
    ]);
    return await prepareImageDataUrls([new File([blob], "photo.jpg", { type: blob.type || "image/jpeg" })]);
  } catch {
    return [];
  }
}

/** A photo they chose, kept in the page to go with their recipe. */
export async function pickedPhoto(file: File): Promise<string> {
  const { prepareImageDataUrls } = await import("@/lib/imageImport");
  const [photo] = await prepareImageDataUrls([file]);
  return photo!;
}

/** The photo cut to its crop. Whole if that fails: better than none. */
export async function croppedPhoto(photo: string, aspect: number, crop: PhotoCrop | undefined): Promise<string> {
  const { encodeCroppedJpeg, isCropped } = await import("@/lib/coverPhoto");
  if (!crop || !isCropped(crop)) return photo;
  try {
    const blob = await encodeCroppedJpeg(await (await fetch(photo)).blob(), aspect, crop);
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return photo;
  }
}
