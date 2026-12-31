import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/** A paywall that counts itself straight to analytics carries no design, so
    a release can't be read against the ones before it. */
it("every paywall is counted through paywallViewed", () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sources(path);
      return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
  const direct = ["app", "components", "lib"]
    .flatMap(sources)
    .filter((path) => /track\(\s*"paywall_viewed"/.test(readFileSync(path, "utf8")));
  expect(direct).toEqual([join("lib", "paywallSeen.ts")]);
});
