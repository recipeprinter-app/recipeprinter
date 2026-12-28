// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { useUntouchedBook } from "@/app/print/state/untouchedBook";
import { keepsItself } from "@/lib/printAutosave";
import type { PrintLayoutSettings } from "@/lib/printProjects";
import { normalizeProjectMeta, type ProjectMeta } from "@/lib/project";
import type { QueueItem } from "@/types/recipe";

const layout = { template: "gingham", showPhoto: true } as unknown as PrintLayoutSettings;
const cards = { projectId: "p" } as unknown as ProjectMeta;
const book = { projectId: "p", sections: [{ id: "s", itemIds: [] }], cookbookMode: true, cover: { title: "Our Favorite Recipes" } } as unknown as ProjectMeta;
const recipe = { id: "r", status: "ready", recipe: {} } as unknown as QueueItem;
type Props = Parameters<typeof useUntouchedBook>[0];
const start: Props = { projectId: "p", cookbookMode: false, building: true, items: [], meta: cards, layout: () => layout };
const made: Props = { ...start, cookbookMode: true, meta: book };
const later: Props = { ...made, building: false };

/** Whether the open book saves itself (app/print/state/openProject.ts). */
function useSaves(props: Props) {
  return keepsItself({ cookbookMode: true, recipeCount: props.items?.length ?? 0, untouchedBook: useUntouchedBook(props) });
}

beforeEach(() => localStorage.clear());

/* Projects filled up with empty cookbooks: every one started was saved, even
   when nothing was ever done with it (Amelia, 2026-12-28). */
it.each<[string, Partial<Props>, boolean]>([
  ["left alone", {}, false],
  ["the Add dialog was only opened", { meta: { ...book, lastImportSource: "apps" } as ProjectMeta }, false],
  ["a recipe was added", { items: [recipe] }, true],
  ["the cover was edited", { meta: { ...book, cover: { title: "Nana's Table" } } as ProjectMeta }, true],
  ["it was named", { meta: { ...book, projectTitle: "Nana's Table" } as ProjectMeta }, true],
  ["the theme was changed", { layout: () => ({ ...layout, template: "classic" }) as unknown as PrintLayoutSettings }, true],
  ["it is a different book", { projectId: "q" }, true],
])("a new cookbook saves itself only once something is done with it: %s", (_what, change, expected) => {
  const { result, rerender, unmount } = renderHook(useSaves, { initialProps: start });
  rerender(made);
  expect(result.current).toBe(false);
  rerender({ ...later, ...change });
  expect(result.current).toBe(expected);
  // And the same after a reload, or in a new tab.
  unmount();
  const read = { ...later, ...change };
  read.meta = normalizeProjectMeta(JSON.parse(JSON.stringify(read.meta)));
  expect(renderHook(useSaves, { initialProps: read }).result.current).toBe(expected);
});

it("saves an empty cookbook it has no record of, as before", () => {
  expect(renderHook(useSaves, { initialProps: later }).result.current).toBe(true);
});
