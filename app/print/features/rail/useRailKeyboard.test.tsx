// @vitest-environment jsdom
import { fireEvent, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NavItem } from "@/lib/usePrintSheets";
import { useRailKeyboard } from "@/app/print/features/rail/useRailKeyboard";

const askToDelete = vi.fn();
vi.mock("@/app/print/state/stores", () => ({
  useAddDialogStore: () => ({ showAddRecipeDialog: false, addMenuOpen: false, addMenuRef: { current: null }, setAddMenuOpen: () => {} }),
  usePageDialogsStore: () => ({ showFeedbackDialog: false, showCookPilotLogin: false }),
  usePendingDeleteStore: () => ({ pendingDelete: null, askToDelete }),
}));

/** The Delete key with `selected` ticked in Organize, and `page` in view. */
function press(selected: string[], page: NavItem | null) {
  const requestDeleteNavItem = vi.fn();
  const { unmount } = renderHook(() =>
    useRailKeyboard({
      activeNavItem: page,
      requestDeleteNavItem,
      effectiveRailSelection: new Set(selected),
      selecting: selected.length > 0,
      clearRailSelection: () => {},
      cookbookMode: true,
    }),
  );
  fireEvent.keyDown(document.body, { key: "Delete" });
  unmount();
  return requestDeleteNavItem;
}

const page = { kind: "recipe", id: "on-screen" } as unknown as NavItem;

describe("the Delete key", () => {
  beforeEach(() => askToDelete.mockClear());

  it("means the recipes selected in Organize, and the page on screen only when none are", () => {
    expect(press(["b", "c"], page)).not.toHaveBeenCalled();
    expect(askToDelete).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "recipes", ids: ["b", "c"] }));
    press(["b"], null);
    expect(askToDelete).toHaveBeenLastCalledWith(expect.objectContaining({ ids: ["b"] }));

    askToDelete.mockClear();
    expect(press([], page)).toHaveBeenCalledWith(page);
    expect(askToDelete).not.toHaveBeenCalled();
  });
});
