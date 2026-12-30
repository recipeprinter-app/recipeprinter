// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ track }));
import { watchPresses } from "@/lib/pressWatch";

/** The presses worth a report, and the ones that aren't. */
let stop = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  track.mockClear();
  document.body.innerHTML = `<button class="btn go">Grandma's soup</button><button class="tab" aria-selected="true">On</button>`;
  const listen = vi.spyOn(window, "addEventListener");
  stop = watchPresses();
  onClick = listen.mock.calls.find(([type]) => type === "click")![1] as typeof onClick;
  listen.mockRestore();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

const go = () => document.querySelector<HTMLElement>(".go")!;
const point = (el: Element, type: string, x = 5) =>
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 5 }));
/** A script can't make a trusted event, so a person's click goes straight to
    the listener. */
let onClick: (event: MouseEvent) => void = () => {};
const click = (el: Element) => onClick({ isTrusted: true, target: el } as unknown as MouseEvent);
const kinds = () => track.mock.calls.map(([, props]) => props.kind);

it("reports a press the browser never delivered, by class and not by label", async () => {
  point(go(), "pointerdown");
  point(document.body, "pointerup");
  await vi.advanceTimersByTimeAsync(3_000);
  expect(kinds()).toEqual(["slipped"]);
  expect(JSON.stringify(track.mock.calls)).not.toContain("soup");
});

it("leaves a drag, and a press that was delivered and answered, alone", async () => {
  point(go(), "pointerdown");
  point(document.body, "pointerup", 60);
  await vi.advanceTimersByTimeAsync(3_000);
  point(go(), "pointerdown");
  point(go(), "pointerup");
  click(go());
  document.body.append("a dialog");
  await vi.advanceTimersByTimeAsync(3_000);
  expect(kinds()).toEqual([]);
});

it("reports a click nothing answered, but not one on what's already chosen", async () => {
  click(document.querySelector(".tab")!);
  await vi.advanceTimersByTimeAsync(3_000);
  expect(kinds()).toEqual([]);
  click(go());
  await vi.advanceTimersByTimeAsync(3_000);
  expect(kinds()).toEqual(["no_response"]);
});

it("stops at five a page", async () => {
  for (let i = 0; i < 8; i += 1) {
    click(go());
    await vi.advanceTimersByTimeAsync(3_000);
  }
  expect(track).toHaveBeenCalledTimes(5);
});
