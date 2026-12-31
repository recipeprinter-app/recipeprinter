// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TemplateThumbnail } from "@/components/print/TemplateThumbnail";
import { RECIPE_PRINT_TEMPLATE_OPTIONS } from "@/lib/printTemplates";

/* A theme's thumbnail is the real card, sitting inside the design panel. The
 * panel's own type rules must not reach into it: one for the panel's title
 * (`.recipe-config-panel h2`) also matched the card's Ingredients and Steps,
 * and drew them nearly twice their size in every theme but Document. */

const TYPE = /^(font|font-size|font-weight|font-family|letter-spacing|line-height|text-transform|color)$/;

const panelSelectors: string[] = [];
postcss.parse(readFileSync(join(process.cwd(), "app/print/print.css"), "utf8")).walkRules((rule) => {
  if (!rule.nodes.some((node) => node.type === "decl" && TYPE.test(node.prop))) return;
  for (const selector of rule.selectors) {
    if (/^\.recipe-(config|design)-panel/.test(selector) && !selector.includes("::")) panelSelectors.push(selector);
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("theme thumbnails", () => {
  it("draw the card's own type, untouched by the panel they sit in", () => {
    expect(panelSelectors.length).toBeGreaterThan(0);
    for (const { id: theme } of RECIPE_PRINT_TEMPLATE_OPTIONS) {
      const { container } = render(
        <aside className="recipe-config-panel recipe-design-panel"><TemplateThumbnail template={theme} cardsDrawn /></aside>,
      );
      const parts = [...container.querySelectorAll(".recipe-card, .recipe-card *")];
      expect(parts.some((part) => part.classList.contains("recipe-card__label"))).toBe(true);
      const reached = panelSelectors.filter((selector) => parts.some((part) => part.matches(selector)));
      expect(reached, theme).toEqual([]);
      cleanup();
    }
  });

  // Out of view on a phone, they put eleven themes' fonts ahead of the page's
  // own scripts: two seconds of a first visit on a slow connection.
  it("wait for the cook's own cards unless they're near view, and are all drawn after them", () => {
    let nearView = false;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void, private options: { rootMargin: string }) {}
      observe() { this.callback([{ isIntersecting: nearView || this.options.rootMargin.startsWith("100000") }]); }
      disconnect() {}
    });
    vi.stubGlobal("requestIdleCallback", (run: () => void) => { run(); return 1; });
    vi.stubGlobal("cancelIdleCallback", () => {});
    const state = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const tiles = (cardsDrawn: boolean) => <>{RECIPE_PRINT_TEMPLATE_OPTIONS.map(({ id }) => <TemplateThumbnail key={id} template={id} cardsDrawn={cardsDrawn} />)}</>;
    const all = RECIPE_PRINT_TEMPLATE_OPTIONS.length;

    const { container, rerender } = render(tiles(false));
    const drawn = () => container.querySelectorAll(".recipe-card").length;
    // A long project is still being laid out when the page's load event fires.
    state.mockReturnValue("complete");
    act(() => { window.dispatchEvent(new Event("load")); });
    expect(drawn()).toBe(0);
    rerender(tiles(true));
    expect(drawn()).toBe(all);
    // A later layout never takes them away again.
    rerender(tiles(false));
    expect(drawn()).toBe(all);
    cleanup();

    state.mockReturnValue("loading");
    nearView = true;
    expect(render(tiles(false)).container.querySelectorAll(".recipe-card").length).toBe(all);
  });
});
