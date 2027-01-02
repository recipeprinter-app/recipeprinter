// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { NavItem, PageSheet } from "@/lib/usePrintSheets";
import type { Section } from "@/types/recipe";

vi.mock("@/components/print/ScaledPage", () => ({ ScaledPage: () => null }));

import { MobilePagesPanel } from "@/components/print/MobilePagesPanel";

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia ??= (query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

type Props = ComponentProps<typeof MobilePagesPanel>;
const RECIPES: Array<[string, string, string[]]> = [
  ["r1", "Dinners", ["Soups", "Weeknight"]],
  ["r2", "Dinners", []],
  ["r3", "Lunches", ["Soups"]],
  ["r4", "Lunches", ["Baking"]],
];

/** A book of two chapters, in Organize on a phone. */
function organize(props: Partial<Props> = {}, recipes = RECIPES) {
  const chapters = [...new Set(recipes.map(([, chapter]) => chapter))];
  const inChapter = (chapter: string) => recipes.filter(([, at]) => at === chapter);
  const sections = chapters.map((chapter) => ({
    id: chapter,
    title: chapter,
    items: inChapter(chapter).map(([id, , tags]) => ({ id, title: id, status: "ready", recipe: { title: id, tags } })),
  })) as unknown as Section[];
  const all = {
    open: true,
    onClose: vi.fn(),
    cookbookMode: true,
    sections,
    navItems: recipes.map(([id], at) => ({ kind: "recipe", recipeId: id, sheetIndex: at, slotIndex: 0, label: id })) as unknown as NavItem[],
    sheets: recipes.map(([id]) => ({ id, slots: [{ kind: "recipe" }] })) as unknown as PageSheet[],
    sectionOfNav: (nav: NavItem) => recipes.find(([id]) => id === nav.recipeId)![1],
    itemIdsForSection: (id: string) => inChapter(id).map(([recipe]) => recipe),
    currentNavIndex: 0,
    missingBookPages: [],
    previewCardSize: "letter",
    cardSize: "letter",
    template: "classic",
    fontScale: 1,
    photoScale: 1,
    onMoveRecipes: vi.fn(() => true),
    onNewChapterFrom: vi.fn(() => true),
    onAddBookPage: vi.fn(),
    onRenameChapter: vi.fn(),
    onDeleteRecipes: vi.fn(),
    organizeMeta: {},
    sortMode: "custom",
    onSort: vi.fn(),
    ...props,
  } as unknown as Props;
  render(<MobilePagesPanel {...all} />);
  act(() => void vi.advanceTimersByTime(1000));
  fireEvent.click(screen.getByRole("button", { name: "Organize" }));
  return all;
}
const filterButton = () => screen.queryByRole("button", { name: /^Filter recipes/ });
const filterBy = (...names: string[]) => {
  fireEvent.click(filterButton()!);
  names.forEach((name) => fireEvent.click(screen.getByRole("menuitemcheckbox", { name: new RegExp(`^${name}`) })));
  fireEvent.click(filterButton()!);
};
const listed = () => [...document.querySelectorAll<HTMLElement>("[data-drop-recipe]")].map((each) => each.dataset.dropRecipe);
const selectAll = () => {
  const start = screen.queryByRole("button", { name: "Select" });
  if (start) fireEvent.click(start);
  fireEvent.click(screen.getByRole("button", { name: "Select all" }));
};

describe("organizing by category on a phone", () => {
  it("lists categories in the filter only when a recipe has one", () => {
    const headings = () => {
      fireEvent.click(filterButton()!);
      return screen.queryByText("Category");
    };
    organize({}, RECIPES.map(([id, chapter]) => [id, chapter, []]));
    expect(headings()).toBeNull();
    cleanup();
    organize();
    expect(headings()).not.toBeNull();
  });

  it("lists matches across chapters once each, selects them all, and moves them", () => {
    const { onMoveRecipes } = organize();
    // The board of chapters, until a category is chosen.
    expect(listed()).toEqual([]);
    filterBy("Soups", "Weeknight");
    expect(listed()).toEqual(["r1", "r3"]);
    selectAll();
    fireEvent.click(screen.getByRole("button", { name: "Move to" }));
    fireEvent.click(within(screen.getByRole("menu", { name: /^Move/ })).getByRole("menuitem", { name: "Dinners" }));
    expect(onMoveRecipes).toHaveBeenCalledWith(["r1", "r3"], "Dinners");
    expect(screen.queryByRole("button", { name: "Move to" })).toBeNull();
  });

  it("keeps a selection across filters, and makes one chapter of it in book order", () => {
    const { onNewChapterFrom } = organize();
    filterBy("Baking");
    selectAll();
    filterBy("Baking", "Weeknight");
    expect(listed()).toEqual(["r1"]);
    fireEvent.click(screen.getByRole("button", { name: "Select r1" }));
    fireEvent.click(screen.getByRole("button", { name: "Move to" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Add chapter" }));
    expect(onNewChapterFrom).toHaveBeenCalledWith(["r1", "r4"]);
  });

  it("keeps the recipes selected when the move is refused", () => {
    organize({ onNewChapterFrom: () => false });
    filterBy("Soups");
    selectAll();
    fireEvent.click(screen.getByRole("button", { name: "Move to" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Add chapter" }));
    expect(screen.getByRole("button", { name: "Move to" })).toBeTruthy();
  });
});

/* The organizer's board counted only what a filter listed, so a book with
 * recipes in no chapter offered no "Select all", and said "drag to reorder, or
 * select one to delete it" about recipes that can be moved into a chapter
 * (experience audit, 2026-12-31). */
describe("recipes in no chapter, beside chapters", () => {
  it("are what Select all selects, and are counted as on screen", () => {
    organize({}, [["r1", "Dinners", []], ["r2", "", []], ["r3", "", []]]);
    selectAll();
    const status = screen.getAllByRole("status").map((node) => node.textContent).join(" ");
    expect(status).toContain("2");
    expect(status).not.toMatch(/not shown|hidden|other/i);
    fireEvent.click(screen.getByRole("button", { name: "Deselect all" }));
    expect(screen.queryByRole("button", { name: "Deselect all" })).toBeNull();
  });

  it("are ticked only from Select or a tap, and the X unticks them", () => {
    organize({}, [["r1", "", []], ["r2", "", []]]);
    const ticks = () => screen.queryAllByRole("button", { name: /^Select r/ });
    expect(ticks()).toHaveLength(0);
    for (const begin of [screen.getByRole("button", { name: "Select" }), document.querySelector("[data-drop-recipe]")!]) {
      fireEvent.click(begin);
      expect(ticks()).toHaveLength(2);
      fireEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
      expect(ticks()).toHaveLength(0);
    }
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect((screen.getByRole("button", { name: "Move to" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

/* The phone's Organize had only the category filter: no search, no sort and no
 * "what still needs work" filters, so a long book was found by scrolling
 * (Amelia, 2026-12-31). */
describe("finding recipes on a phone", () => {
  const search = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search recipes" }), { target: { value } });

  it("searches the whole book, chapters included, and says when nothing matches", () => {
    const { onMoveRecipes } = organize();
    search("lunch");
    expect(listed()).toEqual(["r3", "r4"]);
    search("soups lunch");
    expect(listed()).toEqual(["r3"]);
    selectAll();
    // What was picked in one search is still picked in the next.
    search("zzz");
    expect(listed()).toEqual([]);
    expect(screen.getByText("No recipes match.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Move to" }));
    fireEvent.click(within(screen.getByRole("menu", { name: /^Move/ })).getByRole("menuitem", { name: "Dinners" }));
    expect(onMoveRecipes).toHaveBeenCalledWith(["r3"], "Dinners");
  });

  it("filters to what still needs work, together with a category and a search", () => {
    organize({ organizeMeta: { itemPlacements: { r1: { heroImageUrl: "https://example.com/a.jpg" } } } as unknown as Props["organizeMeta"] });
    filterBy("No photo");
    expect(listed()).toEqual(["r2", "r3", "r4"]);
    filterBy("Soups");
    expect(listed()).toEqual(["r3"]);
    search("dinners");
    expect(listed()).toEqual([]);
  });

  it("starts from the whole book again after Done", () => {
    organize();
    filterBy("No photo");
    search("r1");
    fireEvent.click(screen.getByRole("button", { name: "Done organizing" }));
    fireEvent.click(screen.getByRole("button", { name: "Organize" }));
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
    expect(filterButton()!.getAttribute("aria-label")).toBe("Filter recipes");
  });

  it("asks for the sort that was picked", () => {
    const { onSort } = organize();
    fireEvent.click(screen.getByRole("button", { name: "Sort recipes" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "A–Z by title" }));
    expect(onSort).toHaveBeenCalledWith("title");
  });
});
