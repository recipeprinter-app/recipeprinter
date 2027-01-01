// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PaprikaImportSource } from "@/components/import/PaprikaImportSource";
import type { PaprikaEntry } from "@/lib/paprikaImport";
import { setPaprikaLibrary } from "@/lib/paprikaLibrary";
import type { QueueItem } from "@/types/recipe";

vi.mock("@/components/ImportUsageBadge", () => ({ useImportsLeft: () => null }));
const stored = vi.hoisted(() => [] as Blob[]);
vi.mock("@/lib/localPhotos", () => ({
  putLocalPhoto: async (blob: Blob) => `photo-${stored.push(blob)}`,
  localPhotoUrl: async (id: string) => `blob:${id}`,
}));

afterEach(() => {
  cleanup();
  setPaprikaLibrary(null);
});

function entry(name: string, photoLater: () => Promise<Blob>): PaprikaEntry {
  return {
    id: name,
    queueId: `paprika:${name}`,
    recipe: { title: name, ingredients: [{ name: "1 egg", raw: "1 egg" }], instructions: [] },
    photoLater,
  };
}

// In a large library a photo is read from the file only when its recipe is added.
it("adds a recipe with its photo from the file, and keeps one whose photo can't be read selected", async () => {
  setPaprikaLibrary({
    fileName: "All.paprikarecipes",
    skipped: 0,
    entries: [
      entry("Borscht", async () => new Blob(["borscht"])),
      entry("Kasha", async () => {
        throw new Error("file gone");
      }),
    ],
  });
  const added: QueueItem[] = [];
  render(
    <PaprikaImportSource
      items={[]}
      onAddRecipes={(recipes) => {
        added.push(...recipes);
        return recipes.length;
      }}
      commitLabel="Add"
      onChooseAnotherFile={() => {}}
    />,
  );
  for (const box of screen.getAllByRole("checkbox")) fireEvent.click(box);
  fireEvent.click(screen.getByRole("button", { name: /^Add \(2\)/ }));
  await waitFor(() => expect(added).toHaveLength(1));
  expect(added[0]).toMatchObject({ title: "Borscht", localPhotoId: "photo-1" });
  expect(stored[0].size).toBe("borscht".length);
  // Kasha alone is still selected, and the cook is told.
  await screen.findByRole("button", { name: /^Add( \(1\))?$/ });
  expect(screen.getByRole("alert")).toBeTruthy();
});
