/**
 * Shares a link: the phone's own share sheet where there is one, otherwise a
 * copy to the clipboard. Says which happened, or null if neither did (the
 * share sheet closed without sharing counts as nothing).
 */
export async function shareLink(url: string, text: string): Promise<"native_share" | "copy" | null> {
  if (typeof navigator === "undefined") return null;
  if (opensShareSheet()) {
    try {
      await navigator.share({ url, text });
      return "native_share";
    } catch {
      return null;
    }
  }
  return (await copyLink(url)) ? "copy" : null;
}

/** Whether `shareLink` opens the phone's share sheet here, for the button's words. */
export function opensShareSheet(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.matchMedia?.("(pointer: coarse)").matches) && typeof navigator.share === "function";
}

export async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
