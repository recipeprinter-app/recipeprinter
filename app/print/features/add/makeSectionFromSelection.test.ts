// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { moveItems, addSection, focusName } = vi.hoisted(() => ({
  moveItems: vi.fn(),
  addSection: vi.fn(() => "new"),
  focusName: vi.fn(),
}));
vi.mock("@/app/print/state/stores", () => {
  const store = (own: Record<string, unknown> = {}) => () => new Proxy(own, { get: (target, key) => target[key as string] ?? vi.fn() });
  return {
    useAddDialogStore: store(),
    useAddTargetStore: store(),
    useDeckFocusStore: store({ setPendingRailChapterFocusId: (id: string) => focusName(id) }),
    usePrintJobStore: store({ items: [] }),
    useProjectMetaStore: store({ moveItems, addSection }),
    useQueueStore: store({ items: [] }),
    useToastStore: store({}),
  };
});
import { useAddFlow, type AddFlowDeps } from "@/app/print/features/add/useAddFlow";

const flow = (allowed: boolean, clearRailSelection = vi.fn()) => {
  const order = ["a", "b", "c"];
  const deps = {
    sections: [],
    allowChapters: () => allowed,
    clearRailSelection,
    orderedRailSelection: (selection: ReadonlySet<string>) => order.filter((id) => selection.has(id)),
    moveProjectItem: moveItems,
    setEditingSectionId: vi.fn(),
    setEditingSectionTitle: vi.fn(),
    setNewSectionTitleId: vi.fn(),
  } as unknown as AddFlowDeps;
  return { make: renderHook(() => useAddFlow(deps)).result.current.makeSectionFromSelection, clearRailSelection };
};

describe("a new chapter made from selected recipes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("moves them in together, in book order, and is ready to name", () => {
    const { make, clearRailSelection } = flow(true);
    expect(make(new Set(["c", "a"]))).toBe(true);
    expect(addSection).toHaveBeenCalledTimes(1);
    expect(moveItems.mock.calls).toEqual([[["a", "c"], "new", 0]]);
    expect(focusName).toHaveBeenCalledWith("new");
    expect(clearRailSelection).toHaveBeenCalled();
  });

  // Every other way of making a chapter asks for Studio; this one didn't, so
  // selecting recipes first got around it.
  it("asks for Studio first, and refused, changes nothing and keeps the selection", () => {
    const { make, clearRailSelection } = flow(false);
    make(new Set(["a"]));
    expect(addSection).not.toHaveBeenCalled();
    expect(moveItems).not.toHaveBeenCalled();
    expect(clearRailSelection).not.toHaveBeenCalled();
  });
});
