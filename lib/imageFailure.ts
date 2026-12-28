import { reportUnavailablePhoto } from "@/lib/photoUnavailableReport";

/** Photos that failed on this page and have not loaded since, by their own link. */
const failedPhotos = new Set<string>();

/** Whether the cook is looking at this photo's place with no photo in it. */
export function photoFailedOnScreen(url: string): boolean {
  return failedPhotos.has(url);
}

/** Replaces the browser's broken-image glyph with the shared unavailable-photo
    treatment supplied by the image's containing frame, and records which kind
    of photo it was (`photo_unavailable`). `original` is the photo's own link
    when the image was showing its preview. */
export function markImageUnavailable(image: HTMLImageElement, original?: string): void {
  const url = original || image.getAttribute("src");
  if (!image.hidden) reportUnavailablePhoto(url);
  if (url) failedPhotos.add(url);
  image.hidden = true;
  image.parentElement?.classList.add("has-unavailable-photo");
}

export function markImageAvailable(image: HTMLImageElement): void {
  failedPhotos.delete(image.getAttribute("src") ?? "");
  image.hidden = false;
  image.parentElement?.classList.remove("has-unavailable-photo");
}
