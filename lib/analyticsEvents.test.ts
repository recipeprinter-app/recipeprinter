import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && path !== join("lib", "analytics.ts") ? [path] : [];
  });

/** An event nothing sends reads as "nobody does this" in a report. */
it("every declared event is sent, or says it no longer is", () => {
  const code = ["app", "components", "lib"].flatMap(sources).map((path) => readFileSync(path, "utf8")).join("\n");
  const declared = readFileSync(join("lib", "analytics.ts"), "utf8").split("export type EventProps = {")[1].split("\n};")[0];
  // Each event with the comment above it.
  const events = [...declared.matchAll(/((?:^ {2}\/\*\*(?:(?!\*\/)[\s\S])*\*\/\n)?)^ {2}([a-z_]+): /gm)];
  expect(events.length).toBeGreaterThan(100);
  const silent = events.filter(([, comment, name]) => !code.includes(`"${name}"`) && !/No longer sent/.test(comment)).map(([, , name]) => name);
  expect(silent).toEqual([]);
});
