import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * What /print downloads before anyone presses anything (docs/print-architecture.md, "What /print
 * loads up front"). Follows the page's plain imports; `import()` is where on-demand code starts.
 */
const ENTRIES = ["app/print/page.tsx", "app/layout.tsx"];

/** Dialog files allowed in first load, and why. Anything else goes through `loadOnDemand`. */
const UP_FRONT: Record<string, string> = {
  "components/Dialog.tsx": "the frame every dialog is drawn in",
  "components/ConfirmDialog.tsx": "0.4 kB, and it guards deleting things",
  "components/PrintDialogs.tsx": "0.6 kB, shown by Print itself",
  "components/RenameProjectDialog.tsx": "0.6 kB",
  "components/CookbookWelcomeDialog.tsx": "0.7 kB, opens by itself as a new book arrives",
};
/** Big things nothing on the page needs yet, whose files aren't named "Dialog". */
const ON_DEMAND = [
  "components/ImportPanel.tsx",
  "components/FeedbackButton.tsx",
  "components/print/MobilePagesPanel.tsx",
  "components/print/ReplaceRun.tsx",
  // The recipe picker. A small dialog or a shared setting once brought it in unnoticed.
  "components/import/RecipeSourceList.tsx",
  // My recipes. An import is filed there once it has landed (lib/queue.ts), which draws nothing.
  "lib/recipeLibrary.ts",
];

const IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?["']([^"']+)["']/g;

function fileFor(from: string, specifier: string): string | null {
  const path = specifier.startsWith("@/")
    ? specifier.slice(2)
    : specifier.startsWith(".")
      ? normalize(join(dirname(from), specifier))
      : null;
  if (!path) return null;
  return ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
    .map((end) => path + end)
    .find((file) => /\.tsx?$/.test(file) && existsSync(file) && statSync(file).isFile()) ?? null;
}

/** Every file in first load, with the file that brought it in. */
function firstLoad(): Map<string, string> {
  const broughtBy = new Map(ENTRIES.map((entry) => [entry, ""]));
  for (const file of broughtBy.keys()) {
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const imported = fileFor(file, specifier);
      if (imported && !broughtBy.has(imported)) broughtBy.set(imported, file);
    }
  }
  return broughtBy;
}

describe("/print's first load", () => {
  const loaded = firstLoad();

  it("follows the page's imports", () => {
    expect(loaded.size).toBeGreaterThan(300);
    expect(loaded.has("components/print/PrintDeck.tsx")).toBe(true);
  });

  it("has no dialog or panel a press opens: mount it with lib/loadOnDemand", () => {
    const early = [...loaded]
      .filter(([file]) => (/Dialogs?\.tsx$/.test(file) && file.startsWith("components/")) || /\/[A-Z]\w*Dialog\.tsx$/.test(file) || ON_DEMAND.includes(file))
      .filter(([file]) => !(file in UP_FRONT))
      .map(([file, from]) => `${file} (imported by ${from})`);
    expect(early).toEqual([]);
  });

  it("allows only dialogs that are really there", () => {
    expect(Object.keys(UP_FRONT).filter((file) => !loaded.has(file))).toEqual([]);
  });

  it("keeps the on-demand list pointing at real files", () => {
    expect(ON_DEMAND.filter((file) => !existsSync(file))).toEqual([]);
  });
});
