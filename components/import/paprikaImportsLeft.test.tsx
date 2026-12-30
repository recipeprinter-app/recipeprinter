// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ImportsUncountedHere } from "@/components/ImportUsageBadge";
import { PaprikaImportSource } from "@/components/import/PaprikaImportSource";
import { markImportsUnlimited, resetImportUsageForTest } from "@/lib/importMeter";
import type { PaprikaLibrary } from "@/lib/paprikaImport";
import { setPaprikaLibrary } from "@/lib/paprikaLibrary";

vi.mock("@/lib/analytics", () => ({ track: vi.fn(), truncateReason: String }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetImportUsageForTest();
});

function picker({ recipes, used, uncounted = false, singleSelect = false }: { recipes: number; used?: number; uncounted?: boolean; singleSelect?: boolean }) {
  if (used !== undefined) {
    localStorage.setItem("recipeprinter:import-usage:v1", JSON.stringify({ used, limit: 10, nextFreeAt: Date.UTC(2099, 0, 1), enforcing: true }));
    resetImportUsageForTest();
  }
  setPaprikaLibrary({
    fileName: "Export.paprikarecipes",
    skipped: 0,
    entries: Array.from({ length: recipes }, (_, index) => ({ id: `u${index}`, queueId: `paprika:u${index}`, recipe: { title: `Recipe ${index}`, ingredients: [], instructions: [] } })),
  } as unknown as PaprikaLibrary);
  return render(
    <ImportsUncountedHere.Provider value={uncounted}>
      <PaprikaImportSource items={[]} onAddRecipes={() => 0} commitLabel="Add" onChooseAnotherFile={() => {}} singleSelect={singleSelect} />
    </ImportsUncountedHere.Provider>,
  );
}
const note = (view: ReturnType<typeof picker>) => view.container.querySelector("[data-imports-left]")?.getAttribute("data-imports-left") ?? null;

// The whole library picked at once found out only after Add.
test.each([
  { name: "never imported", recipes: 14, shows: "10" },
  { name: "some used", recipes: 14, used: 6, shows: "4" },
  { name: "all of it fits", recipes: 4, used: 6, shows: null },
  { name: "one recipe at a time", recipes: 14, used: 6, singleSelect: true, shows: null },
  { name: "a bought book, or a plan", recipes: 14, used: 6, uncounted: true, shows: null },
])("a Paprika library bigger than the imports left says so: $name", ({ shows, name: _name, ...given }) => {
  const view = picker(given);
  expect(note(view)).toBe(shows);
  act(() => markImportsUnlimited());
  expect(note(view)).toBeNull();
});
