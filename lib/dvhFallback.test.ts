import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import postcss, { type AcceptedPlugin, type Declaration } from "postcss";
import { describe, expect, it } from "vitest";
import config from "../postcss.config.mjs";

/**
 * Chrome before 108 and Safari before 15.4 don't know `dvh` and drop the whole
 * declaration. On /print that left the workspace with no height: the page
 * scrolled instead of its panels, and the preview never moved (Chrome 103,
 * 2026-12-30). So every height in `dvh` we ship has the same one in `vh` first.
 */
const require = createRequire(resolve("postcss.config.mjs"));
const plugins = Object.entries(config.plugins as Record<string, object>).map(
  ([name, options]) => require(name)(options) as AcceptedPlugin,
);

async function missingFallbacks(file: string) {
  const { root } = await postcss(plugins).process(readFileSync(file, "utf8"), { from: resolve(file) });
  const missing: string[] = [];
  let checked = 0;
  (root as postcss.Root).walkDecls((decl) => {
    if (!/\ddvh\b/.test(decl.value)) return;
    const parent = decl.parent?.parent;
    if (parent?.type === "atrule" && "params" in parent && /dvh/.test(String(parent.params))) return;
    checked += 1;
    // A custom property keeps a value it can't use, so an earlier one is no help.
    const before = decl.prev() as Declaration | undefined;
    const covered =
      !decl.variable &&
      before?.type === "decl" &&
      before.prop === decl.prop &&
      before.value === decl.value.replace(/(\d)dvh\b/g, "$1vh");
    if (!covered) missing.push(`${decl.prop}: ${decl.value}`);
  });
  return { missing, checked };
}

describe("heights in dvh", () => {
  it.each(["app/globals.css", "app/print/print.css"])("%s falls back to vh for browsers without it", async (file) => {
    const { missing, checked } = await missingFallbacks(file);
    expect(checked).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  }, 60_000); // Tailwind reads every component to build globals.css
});
