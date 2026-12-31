/**
 * The picture beside the sign-in form on a computer: dialog-themes-sharp.jpg,
 * saved ahead of time as AVIF, half the size with the small print as sharp.
 * New names when it is redrawn: browsers keep /images for a day.
 */
export const SIGN_IN_ART = {
  srcSet: [1080, 1440, 1920].map((width) => `/images/sign-in-themes-${width}.avif ${width}w`).join(", "),
  // It fills half the window and is 2:3, so a tall window sets its width.
  sizes: "max(50vw, 67vh)",
  /** 24px wide and blurred: shown until the picture arrives. */
  standIn: "data:image/webp;base64,UklGRqAAAABXRUJQVlA4IJQAAADwBQCdASoYACQAPpE8lkelo6IhKq34sBIJZQC4MBZuaBCr+h0f4uoLA/s/hjYqsJk4kThqG0i1QAD+8luEvo6TXmJohylCbOeOIDILC9F0hPCbP8hWPDoPf7oEKa956m/LRsiYuU58PXVULQGG4ny9LNBZaI1qgnFUOQDyzy4w2wEM4LUyiIFMANncdix7x6Wx0AAA",
};

let warmed: HTMLImageElement | null = null;

/** Sign-in is one press away: start its picture, where there's room for it
    (the same 1024px as .sign-in-screen__art). */
export function warmSignInArt(): void {
  if (warmed || !window.matchMedia?.("(min-width: 1024px)").matches) return;
  warmed = new window.Image();
  warmed.sizes = SIGN_IN_ART.sizes;
  warmed.srcset = SIGN_IN_ART.srcSet;
}
