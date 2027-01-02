import { describe, expect, it } from "vitest";
import { projectFilterFrom, projectsAddress, recipeDetail, shelve, viewFrom } from "@/lib/myRecipes";
import { buildLibraryRows } from "@/lib/recipeLibrary";
import type { PrintProject, PrintProjectSummary } from "@/types/recipe";

const recipe = (title: string) => ({ title, ingredients: [{ raw: `1 ${title}` }], instructions: [] });
const project = (id: string, kind: "cookbook" | "printProject" | undefined, titles: string[], updatedAt = 1) =>
  ({
    id, kind, title: id, updatedAt, createdAt: 1, recipeCount: titles.length,
    sections: [{ id: "s", title: "", items: titles.map((title) => ({ id: `${id}-${title}`, method: "text", source: "", status: "ready", title, addedAt: 1, recipe: recipe(title) })) }],
  }) as unknown as PrintProject & PrintProjectSummary;
const kept = (title: string) => ({ id: `k-${title}`, title, method: "text", source: "", importedAt: 1, recipe: recipe(title) }) as never;
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

describe("which projects are listed (Amelia, 2027-01-01)", () => {
  it("lists every cookbook and every collection, and leaves a single print to its recipe", () => {
    const projects = [
      project("empty-book", "cookbook", []), project("one-book", "cookbook", ["Pie"]), project("old-book", undefined, ["Jam"]),
      project("several", "printProject", ["Soup", "Stew"]), project("single", "printProject", ["Bread"]),
    ];
    const { listed, printOf } = shelve(projects, buildLibraryRows([kept("Bread")], projects), true);
    expect(ids(listed)).toEqual(["empty-book", "one-book", "old-book", "several"]);
    expect([...printOf.values()]).toEqual(["single"]);
  });

  it("never leaves saved work out of reach: a single print nothing leads to is listed", () => {
    const [older, newer] = [project("older", "printProject", ["Bread"], 1), project("newer", "printProject", ["Bread"], 2)];
    // Its recipe prints the newer one, so the older is listed.
    expect(ids(shelve([older, newer], buildLibraryRows([], [older, newer]), true).listed)).toEqual(["older"]);
    // Its recipe was deleted from the list, or it couldn't be read.
    expect(ids(shelve([older], [], true).listed)).toEqual(["older"]);
    // Still reading: not shown, then taken away.
    expect(ids(shelve([older], [], false).listed)).toEqual([]);
  });

  it("moves between the two as recipes come and go", () => {
    const at = (titles: string[]) => {
      const one = project("p", "printProject", titles);
      return ids(shelve([one], buildLibraryRows([], [one]), true).listed);
    };
    expect([at(["Pie"]), at(["Pie", "Jam"]), at(["Pie"])]).toEqual([[], ["p"], []]);
  });
});

it("says when a recipe was added, and which view and projects an address asks for", () => {
  // When it was added, and nothing made up for one that doesn't say.
  const yesterday = Date.now() - 86_400_000;
  expect(recipeDetail({ addedAt: yesterday, sourceHost: "example.com" })).toMatch(/yesterday.*example\.com/);
  expect(recipeDetail({ addedAt: yesterday })).toContain("yesterday");
  expect(recipeDetail({ addedAt: 0, sourceHost: "example.com" })).toBe("example.com");
  expect(["", "?view=recipes", "?view=projects", "?view=else"].map(viewFrom)).toEqual(["all", "recipes", "projects", "all"]);
  // What the page writes, it reads back.
  for (const filter of ["all", "cookbook", "printProject"] as const) {
    const search = projectsAddress("projects", filter).slice("/projects".length);
    expect([viewFrom(search), projectFilterFrom(search)]).toEqual(["projects", filter]);
  }
  expect(projectsAddress("all", "cookbook")).toBe("/projects");
});
