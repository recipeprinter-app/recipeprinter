import { describe, expect, it } from "vitest";
import { factTime, metaParts } from "@/lib/recipeCardLayout";
import { recipeLabel, withRecipeLabel } from "@/lib/recipeHeadings";
import { recipeToText } from "@/lib/recipeText";
import { applyRecipeTargetEdit } from "@/lib/useRecipeInlineEditor";
import type { Recipe } from "@/types/recipe";

const base: Recipe = { title: "Pie", ingredients: [], instructions: [] };
const label = (times: Partial<Recipe>) => recipeLabel({ ...base, ...times }, "time");

/* A recipe that gave its prep and its cook time, and no total, printed the
 * cook time alone, and the prep time was gone without a word (experience
 * audit, 2026-12-31). */
describe("the time a recipe prints", () => {
  it.each([
    ["both, with no total", { prepTime: "PT15M", cookTime: "PT1H" }, "Prep 15 min, cook 1 hr"],
    ["both, one in the cook's own words", { prepTime: "15 min", cookTime: "30 minutes plus chilling" }, "Prep 15 min, cook 30 minutes plus chilling"],
    ["the total, which has both in it", { prepTime: "15 min", cookTime: "30 min", totalTime: "45 min" }, "45 min"],
    ["prep alone", { prepTime: "15 min" }, "15 min"],
    ["cook alone", { cookTime: "30 min" }, "30 min"],
    ["prep beside a cook time of nothing", { prepTime: "15 min", cookTime: "PT0M" }, "15 min"],
    ["cook beside a prep time of nothing", { prepTime: "0 minutes", cookTime: "20 min" }, "20 min"],
  ])("is %s", (_what, times, printed) => {
    const recipe = { ...base, ...times };
    expect(factTime(recipe)).toBe(printed);
    expect(metaParts(recipe)[0].value).toBe(printed);
    expect(recipeToText(recipe)).toContain(printed);
  });

  it("is called what it is, unless the cook named it", () => {
    expect(label({ prepTime: "15 min" })).toBe("Prep time");
    expect(label({ cookTime: "15 min" })).toBe("Cook time");
    expect(label({ prepTime: "15 min", cookTime: "30 min" })).toBe("Time");
    // Books made before this keep the label they print over a total.
    expect(label({ prepTime: "15 min", cookTime: "30 min", totalTime: "45 min" })).toBe("Cook time");
    expect(label({ cookTime: "45 min", totalTime: "45 min" })).toBe("Cook time");
    const both = { ...base, prepTime: "15 min", cookTime: "30 min" };
    expect(recipeLabel(both, "time", { time: "Takes" })).toBe("Takes");
    expect(recipeLabel({ ...both, labels: { time: "" } }, "time")).toBe("");
    // Opened and left alone, the label is still ours to choose.
    expect(withRecipeLabel(both, "time", "Time").labels).toBeUndefined();
  });

  it("keeps both through an edit, and gives way to whatever else is typed", () => {
    const recipe = { ...base, prepTime: "PT15M", cookTime: "PT1H" };
    const edit = (value: string) => applyRecipeTargetEdit(recipe, { kind: "cookTime" }, value, true);
    expect(edit("Prep 15 min, cook 1 hr")).toMatchObject({ prepTime: "15 min", cookTime: "1 hr" });
    const longer = edit("prep 20 min, cook 2 hr");
    expect(longer).toMatchObject({ prepTime: "20 min", cookTime: "2 hr" });
    expect(longer.totalTime).toBeUndefined();
    expect(factTime(edit("2 hours"))).toBe("2 hr");
    expect(factTime(edit(""))).toBe("");
  });
});
