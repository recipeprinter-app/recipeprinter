import { execSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { loadavg } from "node:os";
import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { measure, memory, openLargeBook, settle, typeInOpenRecipe } from "./largeBook";
import { closeCookbookWalkthrough } from "./workspace";

/**
 * How /print performs for a cook with a large cookbook, measured the same way
 * on any commit, so an architecture change can be compared with production
 * (docs/engineering-roadmap.md, "Performance: production vs refactor").
 *
 * Measurement only: never part of the every-push run (E2E_PERF=1 turns it
 * on), never a pass/fail threshold. Runs against the e2e server, whose real
 * services are blanked, on a book opened straight from session storage:
 * nothing imported, billed or sent anywhere.
 *
 * Each scenario reports:
 * - interaction latency: the browser's own Event Timing duration (input to
 *   the next paint), the measure behind INP;
 * - React work: commits, and components that actually rendered (a stub of
 *   React DevTools' hook; flags say which fibers did work this commit);
 * - main-thread cost: long tasks, script, style recalcs and layouts (CDP
 *   Performance metrics);
 * - memory: JS heap after a forced GC, and DOM nodes.
 *
 * PERF_OUT names a JSON-lines file each run appends to; PERF_LABEL tags the
 * build; PERF_CPU lists CPU throttles (default "1,4"; 4 is roughly a mid-range
 * phone or an older laptop); PERF_RUNS fresh pages per throttle (default 3);
 * PERF_SIZES lists book sizes in recipes (default "120"); PERF_STORAGE=1 also
 * counts bytes written to session and local storage per scenario (it wraps
 * setItem, so leave it off when comparing timings). Every row records how busy
 * the machine was before and after its page (`contention`), so pages
 * measured while another session was building can be set aside.
 * Summarize with scripts/perf-compare.mjs.
 *
 * Also per scenario, for the three components with the widest props (the
 * deck, the rail, the settings panel): how often each rendered, and how many
 * of those renders had no prop change at all (the parent re-rendered and took
 * them along). They're found by props only they have, because a production
 * build renames functions.
 */
test.skip(!process.env.E2E_PERF, "measurement only: E2E_PERF=1");
test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "CDP metrics are Chromium's");
test.describe.configure({ timeout: 600_000 });

const SIZES = (process.env.PERF_SIZES ?? process.env.PERF_RECIPES ?? "120").split(",").map(Number);

/** How busy the machine was apart from this run: the 1-minute load average,
    and CPU % of build, test and dev processes running from other checkouts
    (other sessions share this machine). Recorded per page so a report can
    set aside pages measured while something else was working. */
function contention(): { load1: number; otherCpu: number } {
  const load1 = Math.round(loadavg()[0] * 10) / 10;
  let otherCpu = 0;
  try {
    const here = process.cwd();
    const lines = execSync("ps -Ao pid=,pcpu=,command=", { encoding: "utf8" }).split("\n");
    for (const line of lines) {
      const match = line.trim().match(/^(\d+)\s+([\d.]+)\s+(.*)$/);
      if (!match || !/next (build|start|dev)|next-server|vitest|playwright test|tsc|eslint|webpack/.test(match[3])) continue;
      const cwd = execSync(`lsof -a -p ${match[1]} -d cwd -Fn 2>/dev/null || true`, { encoding: "utf8" }).split("\n").find((l) => l.startsWith("n"))?.slice(1) ?? "";
      if (cwd && !cwd.startsWith(here)) otherCpu += Number(match[2]);
    }
  } catch {
    otherCpu = -1;
  }
  return { load1, otherCpu: Math.round(otherCpu) };
}

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const CPUS = (process.env.PERF_CPU ?? "1,4").split(",").map(Number);

for (const size of SIZES) {
  for (const cpu of CPUS) {
    for (let run = 1; run <= RUNS; run++) {
      test(`a ${size}-recipe cookbook at ${cpu}x CPU, run ${run}`, async ({ page }) => {
        await largeCookbook(page, cpu, run, size);
      });
    }
  }
}

/** One fresh page: load, theme, navigate, edit, memory. */
async function largeCookbook(page: Page, cpu: number, run: number, RECIPES: number) {
  const busyBefore = contention();
  await page.setViewportSize({ width: 1440, height: 900 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });

  await openLargeBook(page, RECIPES, Boolean(process.env.PERF_STORAGE));

  const results: Record<string, number | string>[] = [];

  // Load: from navigation until every recipe is in the rail and the page is idle.
  // Usable: the open page is drawn in the deck and the rail lists a recipe to
  // go to. (A cookbook opens on its cover, which has no recipe lines.)
  const loadStart = Date.now();
  await page.goto("/print");
  await page.locator("#recipe-page-deck .recipe-page-slide.is-active").first().waitFor({ timeout: 120_000 });
  await page.locator("[data-rail-recipe]").first().waitFor({ timeout: 120_000 });
  const usableMs = Date.now() - loadStart;
  await closeCookbookWalkthrough(page);
  await expect(page.locator("[data-rail-recipe]")).toHaveCount(RECIPES, { timeout: 120_000 });
  await settle(page);
  const load = await page.evaluate(() => (window as unknown as { __perf: { commits: number; rendered: number; longTasks: number; longTaskMs: number } }).__perf);
  results.push({ scenario: "load", usableMs, settleWallMs: Date.now() - loadStart, commits: load.commits, componentsRendered: load.rendered, longTasks: load.longTasks, longTaskMs: Math.round(load.longTaskMs) });
  results.push(await memory(page, cdp, "memory after load"));
  results.push({
    scenario: "storage after load",
    ...(await page.evaluate(() => {
      const kb = (store: Storage) => Math.round(Array.from({ length: store.length }, (_, i) => store.key(i)!).reduce((n, key) => n + (key.length + (store.getItem(key) ?? "").length) * 2, 0) / 1024);
      return { sessionKB: kb(sessionStorage), localKB: kb(localStorage) };
    })),
  });

  // Theme switching: the two themes free on every book, back and forth.
  const themeTile = (name: string) => page.locator('div[role="button"][aria-pressed]').filter({ hasText: new RegExp(`^${name}`) }).first();
  const themeTileByLabel = async (name: string) => {
    const byLabel = page.locator(`div[role="button"][aria-pressed][aria-label^="${name}"]`).first();
    return (await byLabel.count()) ? byLabel : themeTile(name);
  };
  results.push(
    await measure(page, cdp, "theme switch x6", async () => {
      for (let i = 0; i < 6; i++) {
        const tile = await themeTileByLabel(i % 2 === 0 ? "Pantry" : "Document");
        await tile.click();
        await expect(tile).toHaveAttribute("aria-pressed", "true");
        await settle(page);
      }
    }),
  );

  // Customizing: the theme's text size, two steps up and back.
  const customize = page.getByRole("button", { name: /^Customize/ }).first();
  if (await customize.isVisible().catch(() => false)) {
    await customize.click();
    const slider = page.locator(".recipe-text-size__slider input[type=range]").first();
    if (await slider.isVisible({ timeout: 5000 }).catch(() => false)) {
      results.push(
        await measure(page, cdp, "text size x4", async () => {
          for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft"]) {
            await slider.focus();
            await page.keyboard.press(key);
            await settle(page);
          }
        }),
      );
    }
    await page.keyboard.press("Escape");
  }

  // Navigation: jump to recipes spread through the book from the rail.
  results.push(
    await measure(page, cdp, "rail navigation x8", async () => {
      for (const n of [10, 40, 80, 115, 60, 5, 95, 30].map((n) => Math.max(1, Math.round((n / 120) * RECIPES)))) {
        await page.locator(`[data-rail-recipe="r${n}"]`).first().click();
        await settle(page);
      }
    }),
  );

  // Editing: open an ingredient line and type, as a cook fixing a recipe does.
  results.push(
    await measure(page, cdp, "typing 40 characters in an ingredient", async () => {
      await page.locator(`[data-rail-recipe="r${Math.ceil(RECIPES / 2)}"]`).first().click();
      await settle(page);
      await typeInOpenRecipe(page);
    }),
  );

  results.push(await memory(page, cdp, "memory after all"));

  const busyAfter = contention();
  const busy = { load1Before: busyBefore.load1, load1After: busyAfter.load1, otherCpuBefore: busyBefore.otherCpu, otherCpuAfter: busyAfter.otherCpu };
  const label = process.env.PERF_LABEL ?? "unlabelled";
  const out = process.env.PERF_OUT;
  if (out) for (const row of results) appendFileSync(out, JSON.stringify({ label, cpu, run, recipes: RECIPES, ...busy, ...row }) + "\n");
}
