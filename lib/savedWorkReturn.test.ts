// @vitest-environment jsdom
import { renderHook, act } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { QUEUE_STORAGE_KEY, useQueue } from "./queue";
import type { QueueItem } from "@/types/recipe";
import { noteReturnedRecipeEdited, noteWorkOnPage } from "./savedWorkReturn";
import { resetDraftSavedAtForTest, saveWorkingDraft, takeDraftSavedAt, WORKING_DRAFT_KEY } from "./workingDraft";

const sent = vi.hoisted(() => [] as [string, unknown][]);
vi.mock("@/lib/analytics", async (original) => ({
  ...(await original<typeof import("@/lib/analytics")>()),
  track: (name: string, props: unknown) => sent.push([name, props]),
}));

const at = (day: number, hour: number) => new Date(2027, 0, day, hour).getTime();
const items = (...ids: string[]) => ids.map((id) => ({ id, recipe: { title: id } })) as unknown as QueueItem[];
const left = (over = {}) => ({ id: "book", from: "browser" as const, savedAt: at(4, 22), cookbook: false, items: items("a", "b"), ...over });

beforeEach(() => {
  sent.length = 0;
  sessionStorage.clear();
  localStorage.clear();
  resetDraftSavedAtForTest();
});

it("counts work back on a later day, once, however often the page reloads", () => {
  noteWorkOnPage(left(), at(5, 7));
  noteWorkOnPage(left(), at(5, 9));
  expect(sent).toEqual([["saved_work_reopened", { from: "browser", daysSinceSaved: 1, cookbook: false, recipes: 2 }]]);
  noteWorkOnPage(left({ id: "other" }), at(5, 9));
  noteWorkOnPage(left(), at(6, 9));
  expect(sent).toHaveLength(3);
});

it.each([
  ["the same day", { savedAt: at(5, 1) }],
  ["work that just arrived", { savedAt: null }],
  ["an empty book", { items: [] }],
])("doesn't count %s, or an edit to it", (_, over) => {
  noteWorkOnPage(left(over), at(5, 9));
  noteReturnedRecipeEdited("a", at(5, 9));
  expect(sent).toEqual([]);
});

it("counts the first edit to a recipe that came back, not to one added since", () => {
  noteWorkOnPage(left({ from: "account", savedAt: at(1, 9) }), at(5, 9));
  noteReturnedRecipeEdited("new", at(5, 9));
  expect(sent).toHaveLength(1);
  noteReturnedRecipeEdited("a", at(5, 9));
  noteReturnedRecipeEdited("b", at(5, 10));
  expect(sent.slice(1)).toEqual([["saved_work_edited", { from: "account", daysSinceSaved: 4 }]]);
});

it("reads when the browser's work was stored before this visit's own saves, once", () => {
  localStorage.setItem(WORKING_DRAFT_KEY, `{"v":2,"savedAt":${at(1, 9)},"queue":[],"meta":null,"base":null}`);
  saveWorkingDraft();
  expect(takeDraftSavedAt()).toBe(at(1, 9));
  expect(takeDraftSavedAt()).toBeNull();
});

it("hears an edit from the one place every recipe edit passes through", async () => {
  const recipe = { title: "Pie", ingredients: [], instructions: [] };
  sessionStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify([{ id: "a", status: "ready", title: "Pie", recipe }]));
  const { result } = renderHook(() => useQueue());
  noteWorkOnPage(left({ savedAt: Date.now() - 3 * 86_400_000 }));
  act(() => result.current.updateRecipe("a", { ...recipe, title: "Apple pie" } as never));
  await vi.waitFor(() => expect(sent.map(([name]) => name)).toContain("saved_work_edited"));
});
