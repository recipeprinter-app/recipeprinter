// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ track }));
import { controlName, watchPresses } from "@/lib/pressWatch";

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
const point = (el: Element, type: string, x = 5, more: object = {}) =>
  el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 5 }), more));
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

it("counts one control once a page, however often it's pressed, and five controls at most", async () => {
  for (let i = 0; i < 3; i += 1) {
    click(go());
    await vi.advanceTimersByTimeAsync(3_000);
  }
  expect(track).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 8; i += 1) {
    const other = document.body.appendChild(document.createElement("button"));
    other.className = `rp-other-${i}`;
    click(other);
    await vi.advanceTimersByTimeAsync(3_000);
  }
  expect(track).toHaveBeenCalledTimes(5);
});

it("watches a page's words that open when pressed, but not a field already open", async () => {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<li class="recipe-card__editable-line--editable"><span>2 eggs</span></li>
     <li class="recipe-card__editable-line--editable"><div contenteditable="true">1 onion</div></li>`,
  );
  const [words, open] = document.querySelectorAll("li > *");
  for (const el of [open, words]) {
    point(el, "pointerdown");
    point(document.body, "pointerup");
    await vi.advanceTimersByTimeAsync(3_000);
    expect(kinds()).toEqual(el === open ? [] : ["slipped"]);
  }
  expect(JSON.stringify(track.mock.calls)).not.toContain("eggs");
});

const slip = (down: object = {}) => {
  point(go(), "pointerdown", 5, down);
  point(document.body, "pointerup");
};
const EXPECTED: Array<[string, () => void]> = [
  ["a button that acts on the way down, like the text toolbar's", () => {
    go().addEventListener("mousedown", (event) => event.preventDefault());
    point(go(), "pointerdown");
    point(go(), "mousedown");
    point(document.body, "pointerup");
  }],
  ["the same on a touch screen, where the mouse events follow the finger leaving", () => {
    go().addEventListener("mousedown", (event) => event.preventDefault());
    point(go(), "pointerdown", 5, { pointerType: "touch" });
    point(go(), "pointerup", 5, { pointerType: "touch" });
    point(go(), "mousedown");
  }],
  ["a finger stopping a page it had set scrolling", () => {
    window.dispatchEvent(new Event("scroll"));
    slip({ pointerType: "touch" });
  }],
  ["the second finger of a pinch", () => slip({ isPrimary: false })],
  ["a pinch that began on a button", () => {
    point(go(), "pointerdown");
    point(document.body, "pointerdown", 60, { isPrimary: false });
    point(document.body, "pointerup");
  }],
  ["the browser's own file window", () => {
    const input = document.body.appendChild(Object.assign(document.createElement("input"), { type: "file" }));
    click(go());
    onClick({ isTrusted: false, target: input } as unknown as MouseEvent);
  }],
  ["a print window", () => {
    click(go());
    window.dispatchEvent(new Event("beforeprint"));
  }],
  ["an impatient tap lib/earlyPress.ts has already answered", () =>
    onClick({ isTrusted: true, defaultPrevented: true, target: go() } as unknown as MouseEvent)],
];
it.each(EXPECTED)("leaves alone %s", async (_name, press) => {
  press();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(kinds()).toEqual([]);
});

it("still counts a press lost while the app itself was moving the page", async () => {
  document.body.insertAdjacentHTML("beforeend", "<div data-deck-moving></div>");
  window.dispatchEvent(new Event("scroll"));
  slip({ pointerType: "touch" });
  await vi.advanceTimersByTimeAsync(3_000);
  expect(kinds()).toEqual(["slipped"]);
});

it("names the app's own class before a shared one, so a report says which button", () => {
  expect(controlName(Object.assign(document.createElement("button"), { className: "btn btn-primary rp-import-submit mt-cp-2" }))).toBe("rp-import-submit");
  expect(controlName(go())).toBe("btn.go");
});
