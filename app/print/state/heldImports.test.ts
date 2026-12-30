// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useHeldImports } from "@/app/print/state/followUps";
import { clearHeldImports, heldAmong, heldImports, holdImports, reloadHeldImportsForTest } from "@/lib/heldImports";
import type { QueueItem } from "@/types/recipe";

const recipe = (id: string) => ({ id, method: "paprika", source: "Paprika", status: "ready", title: id, addedAt: 1 }) as QueueItem;

afterEach(() => {
  cleanup();
  clearHeldImports();
});

function page(over: Partial<Parameters<typeof useHeldImports>[0]> = {}) {
  const addReadyRecipes = vi.fn(async (recipes: QueueItem[]) => recipes.length);
  const showToast = vi.fn();
  const props = { projectId: "book", unlimited: false, ready: true, addReadyRecipes, showToast, ...over };
  const hook = renderHook((next: typeof props) => useHeldImports(next), { initialProps: props });
  return { addReadyRecipes, showToast, set: (next: Partial<typeof props>) => act(async () => hook.rerender({ ...props, ...next })), ...hook };
}

test("recipes the free imports ran out on go in once, after upgrading, even across a reload", async () => {
  const rest = [recipe("c"), recipe("d")];
  const before = page();
  act(() => holdImports("book", rest));
  // Picked again meanwhile: still one of each.
  act(() => holdImports("book", [rest[1]!]));
  expect(heldAmong([recipe("a"), ...rest])).toBe(2);
  expect(before.addReadyRecipes).not.toHaveBeenCalled();

  // Signing in or paying took the page away.
  before.unmount();
  reloadHeldImportsForTest();
  const after = page({ ready: false, unlimited: true });
  expect(after.addReadyRecipes).not.toHaveBeenCalled();
  await after.set({ ready: true });
  expect(after.addReadyRecipes).toHaveBeenCalledTimes(1);
  expect(after.addReadyRecipes).toHaveBeenCalledWith(rest);
  expect(after.showToast).toHaveBeenCalledTimes(1);
  expect(heldImports()).toBeNull();
});

test("they never go into a different project", async () => {
  holdImports("book", [recipe("c")]);
  const other = page({ projectId: "another", unlimited: true });
  expect(other.addReadyRecipes).not.toHaveBeenCalled();
  await other.set({ projectId: "book", unlimited: true });
  expect(other.addReadyRecipes).toHaveBeenCalledTimes(1);
});
