// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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

afterEach(cleanup);

describe("theme thumbnails", () => {
  it("draw the card's own type, untouched by the panel they sit in", () => {
    expect(panelSelectors.length).toBeGreaterThan(0);
    for (const { id: theme } of RECIPE_PRINT_TEMPLATE_OPTIONS) {
      const { container } = render(
        <aside className="recipe-config-panel recipe-design-panel"><TemplateThumbnail template={theme} /></aside>,
      );
      const parts = [...container.querySelectorAll(".recipe-card, .recipe-card *")];
      expect(parts.some((part) => part.classList.contains("recipe-card__label"))).toBe(true);
      const reached = panelSelectors.filter((selector) => parts.some((part) => part.matches(selector)));
      expect(reached, theme).toEqual([]);
      cleanup();
    }
  });
});
