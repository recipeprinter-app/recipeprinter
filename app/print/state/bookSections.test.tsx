// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useProjectMeta } from "@/lib/project";
import type { QueueItem } from "@/types/recipe";
import { useBookSections } from "./bookSections";
import { useBookSortLifecycle, useBookSortState } from "./bookSort";

/* In a book sorted A–Z, renaming or adding a recipe crashed the preview: the
 * sort and the chapters' write-back ran in the same moment, and each undid the
 * other until React gave up (found 2026-12-31). They run here in the order
 * /print runs them, the sort first. */
const item = (id: string, title: string) =>
  ({ id, title, status: "ready", recipe: { title, ingredients: [], instructions: [] } }) as unknown as QueueItem;

function book(first: QueueItem[]) {
  let renders = 0;
  return renderHook(
    ({ items }) => {
      // Left to itself the loop never ends here, so the test would hang.
      if (++renders > 200) throw new Error("The sort and the write-back are undoing each other.");
      const projectMeta = useProjectMeta();
      const [sort, lifecycle] = useBookSortState(projectMeta, items);
      useBookSortLifecycle(lifecycle);
      const sections = useBookSections(items, projectMeta);
      return { sort, projectMeta, sections };
    },
    { initialProps: { items: first } },
  );
}

describe("a book sorted A–Z", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  const start = [item("a", "Apple Pie"), item("b", "Banana Bread"), item("t", "Tacos")];
  const order = (hook: ReturnType<typeof book>) => [
    hook.result.current.sections.flatMap((section) => section.items.map((each) => each.id)),
    hook.result.current.projectMeta.meta.sections.flatMap((section) => section.itemIds),
  ];

  it.each([
    ["a recipe is renamed", [item("a", "Zebra Cake"), start[1], start[2]], ["b", "t", "a"]],
    ["a recipe is added", [...start, item("c", "Aioli")], ["c", "a", "b", "t"]],
    ["a recipe is deleted and another renamed", [item("a", "Zebra Cake"), start[2]], ["t", "a"]],
  ])("sorts itself again when %s", (_what, next, sorted) => {
    const hook = book(start);
    act(() => hook.result.current.sort.applyRailSort("title"));
    hook.rerender({ items: next });
    expect(order(hook)).toEqual([sorted, sorted]);
  });

  it("sorts itself again when a recipe is placed out of order", () => {
    const hook = book(start);
    act(() => hook.result.current.sort.applyRailSort("title"));
    act(() => hook.result.current.projectMeta.moveItem("t", hook.result.current.sections[0].id, 0));
    expect(order(hook)).toEqual([["a", "b", "t"], ["a", "b", "t"]]);
  });
});
