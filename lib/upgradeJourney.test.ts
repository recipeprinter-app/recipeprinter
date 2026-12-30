import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * One upgrade is followed by its `trigger`, the id of the prompt that started
 * it, through every event to the purchase (docs/analytics.md). The event types
 * require it; these hold what a type can't.
 */
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
const files = ["app", "components", "lib"].flatMap(sources).map((path) => ({ path, code: readFileSync(path, "utf8") }));

const JOURNEY = /track\(\s*"(?:pro_continue_clicked|auth_started_from_upgrade|purchase_(?:started|completed|cancelled|failed))"/;

describe("an upgrade's events", () => {
  it("never carry the dialog's words as the prompt's id", () => {
    // `trigger: title` sent 16 different headlines, which join to nothing.
    const wordy = files.filter(({ code }) =>
      code.split("\n").some((line) => JOURNEY.test(line) && /trigger:\s*(?:\w+\.)?(?:title|heading|label|copy)\b/i.test(line)),
    );
    expect(wordy.map(({ path }) => path)).toEqual([]);
  });

  it("count one press once: the dialog counts its own Continue, not the page showing it", () => {
    // Settings did both, so every press there was two.
    const twice = files.filter(({ path, code }) => path !== join("components", "ProUpgradeDialog.tsx") && /<ProUpgradeDialog\b/.test(code) && /track\(\s*"pro_continue_clicked"/.test(code));
    expect(twice.map(({ path }) => path)).toEqual([]);
  });
});
