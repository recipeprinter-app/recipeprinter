// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecipeLibrary } from "@/components/projects/RecipeLibrary";
import { buildLibraryRows, type LibraryRow } from "@/lib/recipeLibrary";

/* The one list of a cook's recipes. "Create a cookbook" means every recipe, so
   none may be left out because it was still loading when the button was pressed. */

const rows = (...titles: string[]): LibraryRow[] =>
  buildLibraryRows(
    titles.map((title, at) => ({ id: title, title, method: "url", source: "", importedAt: 100 - at, recipe: { title, ingredients: [{ raw: title }], instructions: [] } }) as never),
    [],
  );
type Props = Parameters<typeof RecipeLibrary>[0];
const start = vi.fn<Props["onStart"]>(async () => true);
const base: Props = {
  rows: rows("Soup", "Pie", "Bread"), loading: false, error: null, signedIn: true, ownsStudio: false,
  onRetry: vi.fn(), onSignIn: vi.fn(), onStart: start, onDelete: vi.fn(async () => {}),
};
const create = () => screen.getByRole("button", { name: /^Create cookbook/ });
const press = async () => act(async () => void fireEvent.click(create()));
const started = () => start.mock.calls.map(([chosen, cookbook]) => [chosen.map((row) => row.title), cookbook]);

afterEach(() => {
  cleanup();
  start.mockReset().mockResolvedValue(true);
});

describe("Create a cookbook, from the home page", () => {
  it("has every recipe ticked, and starts with the ones left ticked", async () => {
    render(<RecipeLibrary {...base} chooseAll />);
    const pie = screen.getByRole("checkbox", { name: "Pie" });
    expect(pie.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(pie);
    await press();
    expect(started()).toEqual([[["Soup", "Bread"], true]]);
  });

  it("waits for the rest of the list when pressed early, then starts once", async () => {
    const view = render(<RecipeLibrary {...base} chooseAll loadingMore />);
    await press();
    await press();
    expect(start).not.toHaveBeenCalled();
    expect(create().getAttribute("aria-busy")).toBe("true");
    await act(async () => view.rerender(<RecipeLibrary {...base} chooseAll rows={rows("Soup", "Pie", "Bread", "Stew")} />));
    expect(started()).toEqual([[["Soup", "Pie", "Bread", "Stew"], true]]);
  });

  it("can be pressed again when nothing could be started", async () => {
    start.mockResolvedValueOnce(false);
    render(<RecipeLibrary {...base} chooseAll />);
    await press();
    await press();
    expect(start).toHaveBeenCalledTimes(2);
  });
});

it("starts with nothing ticked otherwise, and Select all in a search takes only what it found", async () => {
  render(<RecipeLibrary {...base} />);
  expect(screen.queryByRole("button", { name: /^Create cookbook/ })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "pie" } });
  fireEvent.click(screen.getByRole("button", { name: "Select all" }));
  await press();
  expect(started()).toEqual([[["Pie"], true]]);
});

it("names Studio's price beside the button, except to someone who has it", () => {
  const view = render(<RecipeLibrary {...base} chooseAll />);
  expect(document.body.textContent).toMatch(/Studio, \$\d+\.\d\d\/month/);
  for (const ownsStudio of [true, null]) {
    view.rerender(<RecipeLibrary {...base} chooseAll ownsStudio={ownsStudio} />);
    expect(document.body.textContent).not.toContain("Studio");
  }
});
