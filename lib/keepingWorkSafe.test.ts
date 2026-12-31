import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * docs/keeping-work-safe.md, "One way in to each". Its rules hold because every
 * change to a cook's work goes through the module that keeps them. A second way
 * in works on the day it is written and skips them. When this fails, call the
 * module it names; don't add to the list.
 */
const ONE_WAY_IN: Array<{ what: string; pattern: RegExp; only: string[] }> = [
  { what: "writing an account's projects", pattern: /recipePrinterProjectPath|["'`]printProjects["'`]/, only: ["lib/printProjects.ts", "lib/firebase/recipePrinterPaths.ts"] },
  {
    what: "signing out",
    // anonymousSession ends the invisible session a cook never had.
    pattern: /import\s*\{[^}]*\bsignOut\b[^}]*\}\s*from\s*["']firebase\/auth["']/,
    only: ["lib/sessionEnd.ts", "lib/anonymousSession.ts"],
  },
  {
    what: "the browser's copies of a cook's work",
    pattern: /["'`]recipeprinter:(queue|project-meta|working-draft|working-base|working-owner|local-projects|project-index|owed-saves):/,
    only: ["lib/workingDraft.ts", "lib/localProjects.ts", "lib/projectIdentity.ts", "lib/owedSaves.ts"],
  },
];

const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const sources = ["app", "components", "lib"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => ({ file: join(dir, file), text: readFileSync(join(dir, file), "utf8") })),
);

it("a cook's work is changed only through the modules that keep it safe", () => {
  for (const { what, pattern, only } of ONE_WAY_IN) {
    // Comments are only worth taking out of a file that matches with them in.
    const found = sources.filter(({ text }) => pattern.test(text) && pattern.test(code(text))).map(({ file }) => file);
    expect(found.filter((file) => !only.includes(file)), what).toEqual([]);
    expect(found.length, `${what}: the check still matches something`).toBeGreaterThan(0);
  }
});
