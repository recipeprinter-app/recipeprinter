import { expect, type CDPSession, type Page } from "@playwright/test";

/**
 * A large cookbook on /print, and what an action on it costs. Shared by the
 * measuring script (e2e/perf.spec.ts) and the limit every release passes
 * (e2e/large-book.spec.ts).
 */
const CHAPTERS = 8;

function book(RECIPES: number) {
  const items = Array.from({ length: RECIPES }, (_, i) => {
    const title = `Recipe ${String(i + 1).padStart(3, "0")} ${["Lemon Chicken", "Banana Bread", "Tomato Soup", "Apple Pie", "Beef Stew"][i % 5]}`;
    const recipe = {
      title,
      note: "Family favourite. Double the sauce if serving a crowd, and save a cup of the cooking water.",
      servings: "4",
      ingredients: Array.from({ length: 10 }, (_, k) => ({ raw: `${k + 1} cup ingredient number ${k + 1}, chopped` })),
      instructions: Array.from({ length: 7 }, (_, k) => ({
        step: k + 1,
        text: `Step ${k + 1}: stir everything together over medium heat until it is smooth and just starting to bubble.`,
      })),
      image: i % 3 === 0 ? "/images/tomatoes.svg" : undefined,
    };
    return { id: `r${i + 1}`, method: "manual", source: "test", status: "ready", title, addedAt: i, recipe };
  });
  const per = Math.ceil(RECIPES / CHAPTERS);
  const sections = Array.from({ length: CHAPTERS }, (_, c) => ({
    id: `s${c + 1}`,
    title: `Chapter ${c + 1}`,
    itemIds: items.slice(c * per, (c + 1) * per).map((item) => item.id),
  }));
  return { items, sections };
}

/** Installed before the app: counts React commits and the components each one rendered. */
function instrument(countStorage: boolean) {
  const w = window as unknown as Record<string, unknown>;
  const perf = { storageBytes: 0, storageWrites: 0, commits: 0, rendered: 0, events: [] as number[], longTasks: 0, longTaskMs: 0, watch: {} as Record<string, { renders: number; unchanged: number; callbacksOnly: number; changed: Record<string, number> }> };
  w.__perf = perf;
  // Bytes the page writes to session and local storage (two bytes a character,
  // as browsers count them against the ~5 MB quota).
  // Only when asked (PERF_STORAGE=1): wrapping setItem costs a little on every write.
  if (countStorage) {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      perf.storageWrites++;
      perf.storageBytes += (key.length + String(value).length) * 2;
      return setItem.call(this, key, value);
    };
  }
  // Props only each of these components takes (PrintDeck, PageRail, PrintConfigPanel).
  const WATCH: Array<[string, string[]]> = [
    ["deck", ["singleRecipePrintView", "previewMeasuring", "showCutLines"]], // showCutLines: DeckPane takes the other two as well
    ["rail", ["bookCapReached", "hasRecipes"]],
    ["panel", ["configPanelRef", "setCardSize"]],
  ];
  const watchName = (props: unknown) => {
    if (!props || typeof props !== "object") return null;
    for (const [name, keys] of WATCH) if (keys.every((key) => key in (props as object))) return name;
    return null;
  };
  type Watched = { memoizedProps: Record<string, unknown> | null };
  const COMPONENT = new Set([0, 1, 11, 14, 15]); // function, class, forwardRef, memo, simple memo
  type Fiber = Watched & { tag: number; flags: number; alternate: Fiber | null; child: Fiber | null; sibling: Fiber | null };
  const visit = (root: Fiber) => {
    const stack: Fiber[] = [root];
    while (stack.length) {
      const fiber = stack.pop()!;
      // PerformedWork (1): this fiber rendered in this commit. A fresh fiber mounted.
      if (COMPONENT.has(fiber.tag) && (!fiber.alternate || fiber.flags & 1)) {
        perf.rendered++;
        const name = watchName(fiber.memoizedProps);
        if (name) {
          const entry = (perf.watch[name] ??= { renders: 0, unchanged: 0, callbacksOnly: 0, changed: {} });
          entry.renders++;
          const before = fiber.alternate?.memoizedProps;
          if (before) {
            const changed = Object.keys(fiber.memoizedProps!).filter((key) => !Object.is(before[key], fiber.memoizedProps![key]));
            if (changed.length === 0) entry.unchanged++;
            // Only new functions or elements (rebuilt by the parent each
            // render), no data: a render a stable parent would have spared.
            const rebuilt = (value: unknown) =>
              typeof value === "function" || (!!value && typeof value === "object" && "$$typeof" in (value as object));
            if (changed.length > 0 && changed.every((key) => rebuilt(fiber.memoizedProps![key]))) entry.callbacksOnly++;
            for (const key of changed) entry.changed[key] = (entry.changed[key] ?? 0) + 1;
          }
        }
      }
      // A subtree React skipped keeps its old children: nothing below rendered.
      const skipped = fiber.alternate && fiber.child === fiber.alternate.child;
      if (fiber.child && !skipped) stack.push(fiber.child);
      if (fiber.sibling && fiber !== root) stack.push(fiber.sibling);
    }
  };
  w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    isDisabled: false,
    renderers: new Map(),
    inject: () => 1,
    checkDCE: () => {},
    onScheduleFiberRoot: () => {},
    onCommitFiberUnmount: () => {},
    onPostCommitFiberRoot: () => {},
    onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
      perf.commits++;
      if (root.current.child) visit(root.current.child);
    },
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as Array<PerformanceEventTiming & { interactionId?: number }>) {
      if (entry.interactionId) perf.events.push(entry.duration);
    }
  }).observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      perf.longTasks++;
      perf.longTaskMs += entry.duration;
    }
  }).observe({ type: "longtask", buffered: true });
}

const METRICS = ["ScriptDuration", "TaskDuration", "LayoutCount", "LayoutDuration", "RecalcStyleCount", "RecalcStyleDuration"] as const;

async function metrics(cdp: CDPSession) {
  const { metrics: list } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(list.map((m) => [m.name, m.value])) as Record<string, number>;
}

/** Until the page has been idle twice: what a change set off has finished. */
export async function settle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const idle = (n: number) =>
          // A frame first: after some changes (a text-size step down) Chrome hands out no
        // idle period until it draws one, so the wait ran to its timeouts on a quiet page.
        n === 0 ? resolve() : requestAnimationFrame(() => requestIdleCallback(() => setTimeout(() => idle(n - 1), 50), { timeout: 4000 }));
        idle(3);
      }),
  );
}

export async function measure(page: Page, cdp: CDPSession, name: string, act: () => Promise<void>) {
  await settle(page);
  await page.evaluate(() => {
    const perf = (window as unknown as { __perf: Record<string, unknown> }).__perf;
    Object.assign(perf, { storageBytes: 0, storageWrites: 0, commits: 0, rendered: 0, events: [], longTasks: 0, longTaskMs: 0, watch: {} });
  });
  const before = await metrics(cdp);
  const started = Date.now();
  await act();
  await settle(page);
  const wall = Date.now() - started;
  const after = await metrics(cdp);
  const perf = await page.evaluate(() => (window as unknown as { __perf: { storageBytes: number; storageWrites: number; commits: number; rendered: number; events: number[]; longTasks: number; longTaskMs: number; watch: Record<string, { renders: number; unchanged: number; callbacksOnly: number; changed: Record<string, number> }> } }).__perf);
  const events = [...perf.events].sort((a, b) => a - b);
  const result: Record<string, number | string> = {
    scenario: name,
    interactions: events.length,
    worstInteractionMs: events.at(-1) ?? 0,
    medianInteractionMs: events.length ? events[Math.floor(events.length / 2)]! : 0,
    commits: perf.commits,
    componentsRendered: perf.rendered,
    longTasks: perf.longTasks,
    longTaskMs: Math.round(perf.longTaskMs),
    settleWallMs: wall,
    storageKB: Math.round(perf.storageBytes / 1024),
    storageWrites: perf.storageWrites,
  };
  for (const [watched, entry] of Object.entries(perf.watch)) {
    result[`${watched}Renders`] = entry.renders;
    result[`${watched}Unchanged`] = entry.unchanged;
    result[`${watched}CallbacksOnly`] = entry.callbacksOnly;
    result[`${watched}ChangedProps`] = Object.entries(entry.changed)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([key, n]) => `${key}:${n}`)
      .join(" ");
  }
  for (const key of METRICS) {
    const delta = (after[key] ?? 0) - (before[key] ?? 0);
    result[key] = key.endsWith("Duration") ? Math.round(delta * 1000) : delta;
  }
  return result;
}

export async function memory(page: Page, cdp: CDPSession, name: string) {
  await settle(page);
  await cdp.send("HeapProfiler.collectGarbage");
  await cdp.send("HeapProfiler.collectGarbage");
  const m = await metrics(cdp);
  return { scenario: name, heapMB: Math.round((m.JSHeapUsedSize / 1048576) * 10) / 10, domNodes: m.Nodes };
}

/** Puts the book in this tab and starts counting. Goes before the first `goto`. */
export async function openLargeBook(page: Page, recipes: number, countStorage = false) {
  const { items, sections } = book(recipes);
  await page.addInitScript(instrument, countStorage);
  await page.addInitScript(
    ([queue, chapters]) => {
      if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
      const parsed = JSON.parse(queue) as Array<{ id: string }>;
      sessionStorage.setItem("recipeprinter:queue:v1", queue);
      sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: parsed.map((item) => item.id) }));
      sessionStorage.setItem("recipeprinter:project-meta:v1", JSON.stringify({ cookbookIntent: true, sections: JSON.parse(chapters) }));
    },
    [JSON.stringify(items), JSON.stringify(sections)] as const,
  );
}

/** Fixes an ingredient of the recipe on screen, as a cook does. */
export async function typeInOpenRecipe(page: Page) {
  // The page the rail went to. The deck draws a window of pages around
  // it, so the first ingredient in the deck is a neighbour's: clicking it
  // scrolls the deck there, which measured that scroll (and, about half
  // the time, an editor that closed under the typing) instead of typing.
  const line = page.locator("#recipe-page-deck .recipe-page-slide.is-active .recipe-card__ingredients li [data-edit-text]").first();
  const field = page.locator("#recipe-page-deck [contenteditable='true']:focus");
  await line.click();
  if ((await field.count()) === 0) await line.click();
  await expect(field).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.type(" and a little more salt to finish it off", { delay: 60 });
  await page.keyboard.press("Escape");
}
