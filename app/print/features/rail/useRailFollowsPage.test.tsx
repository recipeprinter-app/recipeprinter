// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRailFollowsPage } from "@/app/print/features/rail/useRailFollowsPage";

const ROW = 100;
const VIEW = 400;

/** A list of `ROW`-tall pages in a `VIEW`-tall window. */
function rail() {
  const el = document.createElement("nav");
  document.body.append(el);
  const rect = (top: number, height: number) => ({ top, bottom: top + height, height }) as DOMRect;
  el.getBoundingClientRect = () => rect(0, VIEW);
  const rows = Array.from({ length: 40 }, (_, at) => {
    const row = document.createElement("div");
    row.className = "recipe-page-rail__item";
    row.getBoundingClientRect = () => rect(at * ROW - el.scrollTop, ROW);
    el.append(row);
    return row;
  });
  const show = (at: number) => rows.forEach((row, index) => row.classList.toggle("is-active", index === at));
  const seen = (at: number) => at * ROW >= el.scrollTop && (at + 1) * ROW <= el.scrollTop + VIEW;
  return { el, show, seen };
}

describe("the page list and the page on screen", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("shows the page's row when it changes or the organizer closes, and otherwise leaves the list alone", () => {
    const { el, show, seen } = rail();
    show(0);
    const { rerender } = renderHook(
      (props: { at: number; organizing: boolean }) =>
        useRailFollowsPage({ railScrollRef: { current: el }, activeNavIndex: props.at, focusedSheet: null, organizing: props.organizing }),
      { initialProps: { at: 0, organizing: false } },
    );
    const go = (at: number, organizing = false) => {
      show(organizing ? -1 : at);
      rerender({ at, organizing });
      act(() => void vi.advanceTimersByTime(100));
    };
    for (const at of [30, 39, 12, 0]) {
      go(at);
      expect(seen(at), `page ${at}`).toBe(true);
    }
    // Next door and already in sight: nothing moves.
    go(20);
    const still = el.scrollTop;
    go(19);
    expect(el.scrollTop).toBe(still);
    // The cook is in the list themselves.
    const matches = vi.spyOn(el, "matches").mockReturnValue(true);
    go(35);
    expect(el.scrollTop).toBe(still);
    // Back from the organizer, whose button is in the list, under the pointer.
    go(35, true);
    go(35);
    expect(seen(35)).toBe(true);
    matches.mockRestore();
  });
});
