import { describe, expect, it, vi } from "vitest";
import { importCutShort, importCutShortMessage } from "@/lib/importCutShort";
import { imageSource, prepareImages } from "@/lib/imageImport";

/* One photo of several that couldn't be opened was left out and nothing said
 * so: a recipe photographed in two halves came in as one half (experience
 * audit, 2026-12-31). */
describe("photos of a recipe that couldn't be opened", () => {
  it("are counted, and the cook is told", async () => {
    const files = ["a", "b", "c"].map((name) => new File(["x"], `${name}.jpg`, { type: "image/jpeg" }));
    for (const unread of [0, 1, 2]) {
      const open = vi.fn(async (file: File) => {
        if (files.indexOf(file) < unread) throw new Error("no decoder");
        return "data:image/jpeg;base64,AA";
      });
      const read = await prepareImages(files, open);
      expect(read).toEqual({ images: Array(3 - unread).fill("data:image/jpeg;base64,AA"), unread });
      const cut = importCutShort({ photosUnread: unread });
      expect(Boolean(cut)).toBe(unread > 0);
      if (cut) expect(importCutShortMessage(cut)).toContain("photo");
    }
  });

  it("are named as photos, not as the picker's button", () => {
    const photos = [new File(["x"], "a.jpg"), new File(["x"], "b.jpg")];
    expect(imageSource(photos)).toBe("2 photos");
    expect(imageSource(photos.slice(0, 1))).toBe("a.jpg");
  });
});
