import { execFileSync } from "node:child_process";
import { _android as android, expect, test, type AndroidDevice, type BrowserContext, type Page } from "@playwright/test";
import { deckLink } from "../deckLink";

/**
 * Presses in real Android Chrome, made by the phone's own touch input (`adb
 * shell input`) and not by the browser's debugger. Playwright's "Pixel" is
 * desktop Chromium in a small window: it has no on-screen keyboard and no coast
 * after a swipe, the two things that lose presses on a phone.
 */
let device: AndroidDevice;
let chrome: BrowserContext;
let page: Page;
/** Where the page starts on the phone's screen, and its pixels to one of ours. */
let origin = { x: 0, y: 0, scale: 1 };

const input = (...args: Array<string | number>) => execFileSync("adb", ["shell", "input", ...args.map(String)]);
const onScreen = ({ x, y }: { x: number; y: number }) => [Math.round(origin.x + x * origin.scale), Math.round(origin.y + y * origin.scale)];

async function middle(name: string | RegExp, role: "button" | "menuitem" = "button") {
  const box = await page.getByRole(role, { name }).filter({ visible: true }).first().boundingBox();
  if (!box) throw new Error(`${name} isn't on screen`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const tap = async (name: string | RegExp) => input("tap", ...onScreen(await middle(name)));
/** Up the middle of the deck, fast enough to coast. */
const flick = () => {
  const { width, height } = size;
  input("swipe", ...onScreen({ x: width / 2, y: height * 0.6 }), ...onScreen({ x: width / 2, y: height * 0.25 }), 60);
};
let size = { width: 0, height: 0 };

type Seen = { type: string; on: string; at: number; top: number; moving: boolean };
const seen = () => page.evaluate(() => (window as unknown as { __seen: Seen[] }).__seen);
const atRest = () =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const deck = document.querySelector("#recipe-page-deck")!;
        let top = deck.scrollTop;
        let still = 0;
        const look = () => {
          still = deck.scrollTop === top ? still + 1 : 0;
          top = deck.scrollTop;
          if (still > 20) resolve();
          else requestAnimationFrame(look);
        };
        look();
      }),
  );

test.beforeAll(async ({}, info) => {
  const port = new URL(info.project.use.baseURL!).port;
  // localhost, not the emulator's name for this machine: only a secure origin
  // gets the browser features the app uses.
  execFileSync("adb", ["reverse", `tcp:${port}`, `tcp:${port}`]);
  // A new phone's Chrome opens by asking about notifications, over the page.
  execFileSync("adb", ["shell", "pm", "grant", "com.android.chrome", "android.permission.POST_NOTIFICATIONS"]);
  [device] = await android.devices();
  if (!device) throw new Error("No Android phone or emulator is connected (adb devices)");
  chrome = await device.launchBrowser();
  page = chrome.pages()[0] ?? (await chrome.newPage());
  await page.addInitScript(() => {
    const seen: Seen[] = [];
    Object.assign(window, { __seen: seen });
    let movedAt = -Infinity;
    window.addEventListener("scroll", () => (movedAt = performance.now()), true);
    for (const type of ["pointerdown", "pointerup", "pointercancel", "touchstart", "touchend", "click"])
      window.addEventListener(type, (event) => seen.push({
        type,
        on: (event.target as Element).closest?.("button")?.getAttribute("aria-label") ?? "",
        at: Math.round(performance.now()),
        top: Math.round(document.querySelector("#recipe-page-deck")?.scrollTop ?? -1),
        moving: performance.now() - movedAt < 50,
      }), true);
  });
  await page.goto(`http://localhost:${port}${deckLink({ projectId: "press-cards" })}`, { timeout: 90_000 });
  await expect(page.getByRole("button", { name: "Add a line" }).filter({ visible: true }).first()).toBeVisible({ timeout: 60_000 });
  size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  // One tap says where the page sits: the screen point is ours, the page point is the browser's.
  const at = page.evaluate(
    () => new Promise<{ x: number; y: number; scale: number }>((resolve) => window.addEventListener("pointerdown", (e) => resolve({ x: e.clientX, y: e.clientY, scale: devicePixelRatio }), { once: true, capture: true })),
  );
  const [x, y] = [20, 1000];
  await page.waitForTimeout(200);
  input("tap", x, y);
  const point = await at;
  origin = { x: x - point.x * point.scale, y: y - point.y * point.scale, scale: point.scale };
  console.log(`Android Chrome ${chrome.browser()?.version() ?? ""}, ${device.model()}, page ${size.width}x${size.height}, starts at ${JSON.stringify(origin)}`);
});
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) await info.attach("phone", { body: execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1e8 }), contentType: "image/png" });
});
test.afterAll(async () => {
  await chrome?.close();
  await device?.close();
});

test("a menu opened right after a swipe stays open", async () => {
  await atRest();
  flick();
  await atRest();
  await tap("Add a line");
  await page.waitForTimeout(700);
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("a menu opened from a text field survives the keyboard closing", async () => {
  await atRest();
  const line = (await page.locator(".recipe-page-slide.is-active").getByText("Heat the oil.").filter({ visible: true }).first().boundingBox())!;
  const tall = await page.evaluate(() => visualViewport!.height);
  input("tap", ...onScreen({ x: line.x + line.width / 2, y: line.y + line.height / 2 }));
  await expect.poll(() => page.evaluate(() => visualViewport!.height), { message: "the keyboard opens" }).toBeLessThan(tall - 100);
  // Pressing the button takes the focus from the text, so the keyboard closes
  // and the page grows back under the open menu.
  await tap("Add a line");
  await expect.poll(() => page.evaluate(() => visualViewport!.height), { message: "the keyboard closes" }).toBeGreaterThan(tall - 10);
  await page.waitForTimeout(700);
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("a tap while the page is still coasting does what the browser says it did", async () => {
  await atRest();
  const button = onScreen(await middle("Add a line"));
  await page.evaluate(() => ((window as unknown as { __seen: Seen[] }).__seen.length = 0));
  // One shell, so the tap lands while the deck is still moving.
  const { width, height } = size;
  const [x1, y1, x2, y2] = [...onScreen({ x: width / 2, y: height * 0.6 }), ...onScreen({ x: width / 2, y: height * 0.25 })];
  execFileSync("adb", ["shell", `input swipe ${x1} ${y1} ${x2} ${y2} 60; input tap ${button.join(" ")}`]);
  await atRest();
  await page.waitForTimeout(500);
  const events = await seen();
  console.log("During a coast Android Chrome sent:", JSON.stringify(events));
  // Chrome may take the tap as "stop here" and send no click. If it does send
  // one to the button, the button answers it.
  const pressed = events.some((event) => event.type === "click" && event.on === "Add a line");
  await expect(page.getByRole("menu")).toHaveCount(pressed ? 1 : 0);
  if (pressed) await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await tap("Add a line");
  await expect(page.getByRole("menu")).toBeVisible();
});
