// Records the "See how it works" video: one take in the real /print designer,
// on the sample book in deck.mjs, stepped a frame at a time. The app's clock
// and its CSS animations only move when a frame is taken, so every movement
// is as smooth as it was designed to be however slow the computer is.
//
//   npm run dev -- -p 3330
//   node tools/cookbook-demo/take.mjs [theme...]
//
// Writes frames and the pointer's path to $TMPDIR/cookbook-demo/take for
// compose.mjs. Emulators only; the recipe imported on camera is answered here,
// so nothing is fetched or billed.
import fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { D, openBook, openSignedIn, servePhotos } from "./session.mjs";
import { demoDeck } from "./deck.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const origin = "http://localhost:3330";
const themes = process.argv.length > 2 ? process.argv.slice(2) : ["Supper", "Poster", "Bistro"];
const out = join(D, "take");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const { ctx, page } = await openSignedIn(origin, "take");
const dir = join(D, "deck-take");
await servePhotos(page, dir);
const { url, recipes } = demoDeck(APP, origin, dir, { omit: ["d1"], fontScale: 1.2 });
const LINK = "instagram.com/p/C9xQ2mLtR4k";
let answer; const answered = new Promise((done) => (answer = done));
await page.route("**/api/parse", async (route) => { await answered; await route.fulfill({ status: 200, contentType: "application/json",
  body: JSON.stringify({ success: true, recipes: [{ ...recipes.d1, sourceUrl: `https://www.${LINK}/` }] }) }); });
await openBook(page, url);
const rail = page.locator(".recipe-page-rail");
await rail.getByText(/^Honey Garlic/).filter({ visible: true }).last().click();
await page.waitForTimeout(2500);

// ---- The stepped clock ----
await page.clock.install();
await page.clock.pauseAt(new Date(Date.now() + 1000));
/** Everything animating moves on by `ms`, and no further. */
const animate = (ms) => page.evaluate((ms) => {
  const seen = (window.__seen ??= new WeakSet());
  // The card being dragged eases after the pointer, restarting on every move;
  // stepped, it would never catch up. It's simply where the pointer is.
  const carried = (el) => { for (; el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).position === "fixed") return true; return false; };
  for (const a of document.getAnimations()) {
    if (window.__dragging && a.transitionProperty === "transform" && carried(a.effect?.target)) { a.finish(); continue; }
    if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; continue; }
    if (a.playState !== "paused") continue;
    const t = Number(a.currentTime) + ms, end = Number(a.effect?.getComputedTiming().endTime);
    if (t >= end) a.finish(); else a.currentTime = t;
  }
}, ms);
let clock = 0, shots = 0, last = null;
const frames = []; // one per 60th of a second: [picture, pointer x, y, pressed]
const marks = {}, boxes = {};
const mark = (name) => { marks[name] = frames.length / 60; };
async function tick(ms = 1000 / 60) { const before = Math.floor(clock); clock += ms; await page.clock.runFor(Math.floor(clock) - before); await animate(ms); }
async function shoot() { last = `${String(shots++).padStart(4, "0")}.jpg`; await page.screenshot({ path: join(out, last), type: "jpeg", quality: 95 }); }
let at = [760, 640], down = false;
/** Hold for `s` seconds. every: 1 = a new picture each frame, 2 = every other, 0 = nothing on screen is changing. */
async function hold(s, every = 0) {
  for (let i = 0, n = Math.round(s * 60); i < n; i++) { await tick(); if (!last || (every && i % every === 0)) await shoot(); frames.push([last, ...at, down]); }
}
/** A hand's move: quick off the mark, long to settle, bowed a little, and never quite to the middle. */
async function go(box, { every = 2, off = [.08, .12], pace = 1, bow = .05 } = {}) {
  const from = at, to = [box.x + box.width * (.5 + off[0]), box.y + box.height * (.5 + off[1])];
  const dx = to[0] - from[0], dy = to[1] - from[1], far = Math.hypot(dx, dy);
  const n = Math.round((.16 + .1 * Math.log2(far / 60 + 1)) * 60 * pace);
  for (let i = 1; i <= n; i++) {
    const u = (i / n) ** .8, k = u ** 3 * (10 - 15 * u + 6 * u * u), b = Math.sin(k * Math.PI) * far * bow;
    at = [from[0] + dx * k - dy / far * b, from[1] + dy * k + dx / far * b];
    await page.mouse.move(...at); await tick();
    if (i % every === 0 || i === n) await shoot();
    frames.push([last, ...at, down]);
  }
}
async function press() { await hold(.04); down = true; await page.mouse.down(); await hold(.05, 1); down = false; await page.mouse.up(); }
/** The app gets on with it off camera, blank and half-drawn states included; the video fades from the last picture to where it lands. */
const fades = []; // [frame it starts on, seconds, the picture it leaves]
async function cut(ms, real = 0, fade = .14) { if (last && frames.length) fades.push([frames.length, fade, last]); for (let i = 0; i < ms / 50; i++) await tick(50); if (real) await page.waitForTimeout(real); await tick(50); await shoot(); }
const photosIn = () => page.waitForFunction(() => [...document.querySelectorAll(".recipe-page-slide.is-active img")].every((i) => i.complete && i.naturalWidth), null, { polling: 100 }).catch(() => {});
const boxOf = async (name, locator) => (boxes[name] = await locator.boundingBox());

// ---- The take ----
await page.mouse.move(...at);
await cut(1500);
mark("import");
await hold(.4);
await go(await boxOf("add", page.getByRole("button", { name: /^Add recipes/ }).first()));
await press();
await hold(.2, 1);
const field = page.locator("[role=dialog] input").last();
await go(await boxOf("field", field), { off: [-.2, .1] });
await press();
await hold(.12, 2);
// Pasting starts the import and closes the dialog at once; the link is held
// in its box a moment first, or nobody would see it.
await field.evaluate((el, link) => { el.value = link; }, LINK);
await hold(.5, 4);
await field.evaluate((el) => { el.value = ""; });
await field.fill(LINK);
mark("pasted");
// The dialog fades to the loading page once the deck has settled on it, the
// spinner turns a moment, then the recipe fades in where it was. While it
// loads the deck rings the next recipe along, which pulls the eye away from
// the page being loaded, so that ring is left out until it arrives.
const quiet = await page.addStyleTag({ content: `.recipe-page-slide.is-active, .recipe-page-slide.is-active * { outline-color: transparent !important; }` });
await cut(900, 0, .25);
await hold(1.15, 2);
await quiet.evaluate((el) => el.remove());
answer();
await cut(1500, 1200, .45); await photosIn(); await cut(1500); fades.pop();
mark("arrived");
await hold(1.25, 2);

mark("chapters");
await go(await boxOf("organize", page.getByRole("button", { name: /Organize/ }).first()));
await press();
await cut(2500, 500);
await hold(.3);
await go(await boxOf("cookie", page.getByText(/^Chocolate Mint Cook/).filter({ visible: true }).last()), { off: [.1, .1] });
await hold(.05);
const target = await boxOf("target", page.getByText(/Drag a recipe here/).filter({ visible: true }).first());
mark("drag");
await page.evaluate(() => { window.__dragging = true; });
down = true; await page.mouse.down(); await hold(.06, 1);
// Dropped left of the middle, clear of the caption on a phone.
await go(target, { every: 1, off: [-.8, .2], pace: 1.4, bow: -.05 });
await hold(.08, 1);
await page.evaluate(() => { window.__dragging = false; });
down = false; await page.mouse.up();
await hold(.35, 1);
await hold(.25);
await go(await boxOf("back", page.getByRole("button", { name: "Back to pages" })));
await press();
await cut(2500, 700); await photosIn(); await shoot();

mark("customize");
await hold(.3);
// Three looks, quickly, ending on the one that suits this page best.
for (const [i, name] of themes.entries()) {
  await go(await boxOf(name, page.locator(`[aria-label="${name}"]`).filter({ visible: true }).first()));
  await press();
  await cut(800, 300);
  await hold(i === themes.length - 1 ? .7 : .6);
}

mark("done");
// The finished spread without the editor's marks, for the last shot.
boxes.spread = await page.locator(".recipe-page-slide.is-active").boundingBox();
await page.mouse.move(1196, 400);
await page.addStyleTag({ content: `.recipe-page-toolbar, .recipe-deck-zoom, .recipe-page-slide.is-active .no-print { visibility: hidden !important; }
  .recipe-page-slide.is-active, .recipe-page-slide.is-active *:not([class*="recipe-card__"]) { outline-color: transparent !important; }` });
await cut(800);
fs.writeFileSync(join(out, "take.json"), JSON.stringify({ frames, marks, boxes, fades, clean: last }));
console.log("pictures", shots, "seconds", (frames.length / 60).toFixed(1), marks, boxes);
await ctx.close();
