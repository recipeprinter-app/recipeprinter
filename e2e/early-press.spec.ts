import type { Page } from "@playwright/test";
import { earlyPressInlineScript } from "../lib/earlyPress";
import { expect, test } from "./guarded";

/**
 * A press remembered from before the page was ready (lib/earlyPress.ts) is made
 * once, and only while it is still what the person wants: never twice, never on
 * another page, never on a button that has since changed, gone or been covered.
 *
 * The script runs alone here, on a page whose "React" arrives when the test says
 * so. `e2e/press-lands.spec.ts` presses the real home page.
 */
const PAGE = `<!doctype html><head><script>${earlyPressInlineScript()}</script></head><body>
<button id="go">Go</button>
<form id="form"><input id="field"><button id="send">Send</button></form>
<p id="blank">Something else</p><div style="height:3000px"></div>
<script>
  window.did = [];
  window.reactArrives = () => {
    for (const id of ["go", "send", "form"]) document.getElementById(id)["__reactProps$test"] = {};
    document.getElementById("go").addEventListener("click", () => did.push("go"));
    document.getElementById("form").addEventListener("submit", (event) => {
      event.preventDefault();
      did.push("sent " + document.getElementById("field").value);
    });
  };
</script></body>`;

type Did = { did: string[]; reactArrives: () => void };
const did = (page: Page) => page.evaluate(() => (window as unknown as Did).did);
const reactArrives = async (page: Page) => {
  await page.waitForTimeout(60);
  await page.evaluate(() => (window as unknown as Did).reactArrives());
};
const go = (page: Page) => page.locator("#go").click();
const change = (page: Page, how: (el: HTMLButtonElement) => void) => page.locator("#go").evaluate(how as never);
/** Stops the page's clock that long after the remembered press is made, so how
    slow the machine running this is doesn't matter. */
const clockAfterPress = (page: Page, ms: number) =>
  page.evaluate((later) => {
    const seen = (window as unknown as Did).did;
    const push = seen.push.bind(seen);
    seen.push = (...what) => {
      const then = Date.now();
      Date.now = () => then + later;
      return push(...what);
    };
  }, ms);
const pressAgain = async (page: Page) => {
  await page.waitForFunction(() => (window as unknown as Did).did.length > 0);
  await go(page);
};

const CASES: Array<[name: string, before: (page: Page) => Promise<unknown>, expected: string[], after?: (page: Page) => Promise<unknown>]> = [
  ["one press", go, ["go"]],
  ["three impatient presses", async (page) => { await go(page); await go(page); await go(page); }, ["go"]],
  ["another press just after it was made", (page) => go(page).then(() => clockAfterPress(page, 200)), ["go"], pressAgain],
  ["another press a moment later, which is a new one", (page) => go(page).then(() => clockAfterPress(page, 900)), ["go", "go"], pressAgain],
  ["a form sent twice", async (page) => {
    await page.locator("#field").fill("soup");
    await page.locator("#send").click();
    await page.locator("#field").press("Enter");
  }, ["sent soup"]],
  ["typing on after sending", async (page) => {
    await page.locator("#field").fill("so");
    await page.locator("#field").press("Enter");
    await page.locator("#field").pressSequentially("up");
  }, []],
  ["the app moving to another page", async (page) => { await go(page); await page.evaluate(() => history.pushState({}, "", "/two")); }, []],
  ["leaving the page and coming back", async (page) => { await go(page); await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide"))); }, []],
  ["the button saying something else", async (page) => { await go(page); await change(page, (el) => (el.textContent = "Delete")); }, []],
  ["the button opening or closing something else", async (page) => { await go(page); await change(page, (el) => el.setAttribute("aria-expanded", "true")); }, []],
  ["the button switched off", async (page) => { await go(page); await change(page, (el) => (el.disabled = true)); }, []],
  ["the button marked unavailable", async (page) => { await go(page); await change(page, (el) => el.setAttribute("aria-disabled", "true")); }, []],
  ["the button hidden", async (page) => { await go(page); await change(page, (el) => (el.style.display = "none")); }, []],
  ["the button gone", async (page) => { await go(page); await page.evaluate(() => { const el = document.getElementById("go")!; el.replaceWith(el.cloneNode(true)); }); }, []],
  ["the button scrolled away", async (page) => { await go(page); await page.evaluate(() => window.scrollTo(0, 2000)); }, []],
  ["a dialog over the button", async (page) => {
    await go(page);
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div style="position:fixed;inset:0;background:#fff"></div>'));
  }, []],
  ["Escape", async (page) => { await go(page); await page.keyboard.press("Escape"); }, []],
  ["a press somewhere else", async (page) => { await go(page); await page.locator("#blank").click(); }, []],
];

test("a remembered press is made once, and only while it still makes sense", async ({ context }) => {
  await context.route("http://early.test/**", (route) => route.fulfill({ contentType: "text/html", body: PAGE }));
  const check = async ([name, before, expected, after]: (typeof CASES)[number]) => {
    const page = await context.newPage();
    await page.goto("http://early.test/one");
    await before(page);
    await reactArrives(page);
    await after?.(page);
    await page.waitForTimeout(600);
    expect.soft(await did(page), name).toEqual(expected);
    await page.close();
  };
  // A few at a time: all at once is slow enough to turn one tap into two.
  for (let i = 0; i < CASES.length; i += 4) await Promise.all(CASES.slice(i, i + 4).map(check));
});
