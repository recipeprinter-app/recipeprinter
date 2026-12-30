// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { useRailSelection } from "@/lib/useRailSelection";
import type { QueueItem, Section } from "@/types/recipe";

const item = (id: string, extra: Partial<QueueItem> = {}) => ({ id, status: "ready", title: id, ...extra }) as unknown as QueueItem;
const book = (): Section[] => [
  { id: "s1", items: [item("a"), item("b"), item("blank", { pageKind: "blank" } as Partial<QueueItem>)] },
  { id: "s2", items: [item("c"), item("d")] },
];

function setup({ organizing = true, viewing = null as string | null } = {}) {
  return renderHook(
    ({ sections }: { sections: Section[] }) => {
      const [organizeMode, setOrganizeMode] = useState(organizing);
      return {
        ...useRailSelection({ sections, organizeMode, enterOrganizeMode: () => setOrganizeMode(true), activeSelectableRecipeId: viewing }),
        organizeMode,
        leave: () => setOrganizeMode(false),
      };
    },
    { initialProps: { sections: book() } },
  );
}

describe("selecting recipes in the organizer", () => {
  // The recipe on the page behind the organizer was added to every selection
  // without showing as selected, so moving two recipes moved three.
  it("selects exactly what was chosen, never the recipe in view as well", () => {
    const { result } = setup({ viewing: "d" });
    act(() => result.current.toggleRailSelection("c"));
    act(() => result.current.toggleRailSelection("a"));
    expect(result.current.orderedRailSelection()).toEqual(["a", "c"]);
    act(() => result.current.toggleRailSelection("a"));
    expect(result.current.orderedRailSelection()).toEqual(["c"]);
  });

  it("starts from the recipe in view when selecting begins on the page rail", () => {
    const { result } = setup({ organizing: false, viewing: "a" });
    act(() => result.current.toggleRailSelection("c"));
    expect(result.current.organizeMode).toBe(true);
    expect(result.current.orderedRailSelection()).toEqual(["a", "c"]);
  });

  it("a range covers what is shown, in book order, and no blank pages", () => {
    const { result } = setup();
    act(() => result.current.toggleRailSelection("d"));
    act(() => result.current.selectRailRange("a"));
    expect(result.current.orderedRailSelection()).toEqual(["a", "b", "c", "d"]);
    act(() => result.current.clearRailSelection());
    // A filter is hiding b and c.
    act(() => result.current.selectRailRange("a", ["a", "d"]));
    expect(result.current.orderedRailSelection()).toEqual(["a", "d"]);
  });

  it("selects and deselects many at once, keeping the rest of the selection", () => {
    const { result } = setup();
    act(() => result.current.toggleRailSelection("a"));
    act(() => result.current.setRailSelected(["c", "d"], true));
    expect(result.current.orderedRailSelection()).toEqual(["a", "c", "d"]);
    act(() => result.current.setRailSelected(["c", "d"], false));
    expect(result.current.orderedRailSelection()).toEqual(["a"]);
  });

  it("survives a change to the book, loses a deleted recipe, and ends with the organizer", () => {
    const { result, rerender } = setup();
    act(() => result.current.setRailSelected(["a", "c"], true));
    rerender({ sections: book() });
    expect(result.current.orderedRailSelection()).toEqual(["a", "c"]);
    rerender({ sections: [book()[1]!] });
    expect([...result.current.effectiveRailSelection]).toEqual(["c"]);
    act(() => result.current.leave());
    expect(result.current.effectiveRailSelection.size).toBe(0);
  });
});
