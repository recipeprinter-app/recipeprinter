import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config.mjs";
import postcssConfig from "../postcss.config.mjs";

/**
 * Next reuses a stylesheet from the last build unless that file changed. Adding
 * a CSS step changes none of them, so on 2027-01-01 print.css shipped without
 * the `vh` fallbacks the step writes. The build cache has to depend on the steps.
 */
describe("the build cache", () => {
  it("is thrown away when a CSS build step changes", () => {
    const webpack = nextConfig.webpack as unknown as (config: object, context: object) => {
      cache: { buildDependencies: Record<string, string[]> };
    };
    const config = webpack(
      { optimization: {}, cache: { type: "filesystem", buildDependencies: { config: ["next.config.mjs"] } } },
      { isServer: false, dev: false },
    );
    const tracked = Object.values(config.cache.buildDependencies).flat();
    const ownSteps = Object.keys(postcssConfig.plugins).filter((name) => name.startsWith("."));
    expect(ownSteps.length).toBeGreaterThan(0);
    for (const file of ["postcss.config.mjs", ...ownSteps]) expect(tracked).toContain(resolve(file));
    expect(tracked).toContain("next.config.mjs");
  });
});
