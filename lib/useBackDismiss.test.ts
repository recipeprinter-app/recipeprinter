// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useBackDismiss } from "@/lib/useBackDismiss";

/** The browser's Back button, once it has landed. */
const back = () =>
  act(async () => {
    window.history.back();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });

it("closes one overlay a press, from the top, however many are open", async () => {
  const closed: number[] = [];
  const hooks = [0, 1, 2, 3].map((depth) => {
    const onClose = vi.fn(() => {
      closed.push(depth);
      hooks[depth]!.rerender({ open: false });
    });
    return renderHook(({ open }) => useBackDismiss(open, onClose), { initialProps: { open: true } });
  });
  const seen: number[][] = [];
  for (const _press of hooks) {
    await back();
    seen.push([...closed]);
  }
  expect(seen).toEqual([[3], [3, 2], [3, 2, 1], [3, 2, 1, 0]]);
});
