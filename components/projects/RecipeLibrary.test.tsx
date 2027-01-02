// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipeLibrary } from "@/components/projects/RecipeLibrary";
import { buildLibraryRows, type LibraryRow } from "@/lib/recipeLibrary";

/* The one list of a cook's recipes, on My recipes. "Create a cookbook" means
   every recipe, so none may be left out because it was still loading when the
   button was pressed. */

const rows = (...titles: string[]): LibraryRow[] =>
  buildLibraryRows(
    titles.map((title, at) => ({ id: title, title, method: "url", source: "", importedAt: 10000 - at, recipe: { title, ingredients: [{ raw: title }], instructions: [] } }) as never),
    [],
  );
type Props = Parameters<typeof RecipeLibrary>[0];
const start = vi.fn<Props["onStart"]>(async () => true);
const remove = vi.fn<Props["onDelete"]>(async () => {});
const base: Props = {
  rows: rows("Soup", "Pie", "Bread"), query: "", loading: false, error: null, signedIn: true, ownsStudio: false,
  projects: [{ id: "book", kind: "cookbook", title: "Family Book", recipeCount: 4, coverThumbs: [], sections: [], createdAt: 1, updatedAt: 1 }] as Props["projects"],
  onRetry: vi.fn(), onSignIn: vi.fn(), onStart: start, onDelete: remove,
};
const create = () => screen.getByRole("button", { name: /^Create cookbook/ });
const press = async (button = create()) => act(async () => void fireEvent.click(button));
const named = (name: string | RegExp) => screen.getByRole("button", { name });
const started = () => start.mock.calls.map(([chosen, target]) => [chosen.map((row) => row.title), target]);

// jsdom draws nothing, and a menu closes a frame after its button has no size:
// on a slow machine, before the test could press a row in it.
beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(10, 10, 40, 40));
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  start.mockReset().mockResolvedValue(true);
  remove.mockReset().mockResolvedValue(undefined);
});

describe("Create a cookbook, from the home page", () => {
  it("has every recipe ticked, and starts with the ones left ticked", async () => {
    render(<RecipeLibrary {...base} chooseAll />);
    const pie = screen.getByRole("checkbox", { name: "Pie" });
    expect(pie.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(pie);
    await press();
    expect(started()).toEqual([[["Soup", "Bread"], "cookbook"]]);
  });

  it("waits for the rest of the list when pressed early, then starts once", async () => {
    const view = render(<RecipeLibrary {...base} chooseAll loadingMore />);
    await press();
    await press();
    expect(start).not.toHaveBeenCalled();
    expect(create().getAttribute("aria-busy")).toBe("true");
    await act(async () => view.rerender(<RecipeLibrary {...base} chooseAll rows={rows("Soup", "Pie", "Bread", "Stew")} />));
    expect(started()).toEqual([[["Soup", "Pie", "Bread", "Stew"], "cookbook"]]);
  });

  it("can be pressed again when nothing could be started", async () => {
    start.mockResolvedValueOnce(false);
    render(<RecipeLibrary {...base} chooseAll />);
    await press();
    await press();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("names Studio's price beside the button, except to someone who has it", () => {
    const view = render(<RecipeLibrary {...base} chooseAll />);
    expect(document.body.textContent).toMatch(/Studio, \$\d+\.\d\d\/month/);
    for (const ownsStudio of [true, null]) {
      view.rerender(<RecipeLibrary {...base} chooseAll ownsStudio={ownsStudio} />);
      expect(document.body.textContent).not.toContain("Studio");
    }
  });
});

describe("one recipe", () => {
  it("opens from its row, once it's known whether it has a saved print", async () => {
    const view = render(<RecipeLibrary {...base} printsKnown={false} />);
    await press(named("Pie"));
    expect(start).not.toHaveBeenCalled();
    await act(async () => view.rerender(<RecipeLibrary {...base} />));
    expect(started()).toEqual([[["Pie"], "print"]]);
  });

  it("goes in a new project or one they have", async () => {
    render(<RecipeLibrary {...base} />);
    await press(named("More actions for Pie"));
    await act(async () => void fireEvent.click(screen.getByRole("menuitem", { name: "Add to project" })));
    const dialog = await screen.findByRole("dialog");
    await press(within(dialog).getByRole("button", { name: "Create new project" }));
    for (const name of ["Cookbook", "Recipe cards", "Full pages"]) expect(within(dialog).getByRole("button", { name })).toBeTruthy();
    await press(within(dialog).getByRole("button", { name: "Back" }));
    await press(within(dialog).getByRole("button", { name: /Family Book/ }));
    expect(started()).toEqual([[["Pie"], { project: base.projects[0] }]]);
  });

  it("hears Studio's price only once a cookbook is chosen, and not if they have it", async () => {
    for (const ownsStudio of [false, true]) {
      const { unmount } = render(<RecipeLibrary {...base} ownsStudio={ownsStudio} />);
      await press(named("More actions for Pie"));
      await act(async () => void fireEvent.click(screen.getByRole("menuitem", { name: "Add to project" })));
      const dialog = await screen.findByRole("dialog");
      await press(within(dialog).getByRole("button", { name: "Create new project" }));
      expect(dialog.textContent).not.toContain("Studio");
      await press(within(dialog).getByRole("button", { name: "Cookbook" }));
      expect(started()).toEqual(ownsStudio ? [[["Pie"], "cookbook"]] : []);
      if (!ownsStudio) {
        expect(dialog.textContent).toMatch(/Studio, \$\d+\.\d\d\/month/);
        await press(within(dialog).getByRole("button", { name: "Create cookbook" }));
        expect(started()).toEqual([[["Pie"], "cookbook"]]);
      }
      start.mockClear();
      unmount();
    }
  });

  it("can't be added again to a project that has it", async () => {
    const [soup, pie, bread] = base.rows;
    const inBook = { ...pie!, projects: [{ id: "book", title: "Family Book", cookbook: true }] };
    render(<RecipeLibrary {...base} rows={[soup!, inBook, bread!]} />);
    const open = async () => screen.findByRole("dialog").then((dialog) => within(dialog).getByRole("button", { name: /Family Book/ }) as HTMLButtonElement);
    await press(named("More actions for Pie"));
    await act(async () => void fireEvent.click(screen.getByRole("menuitem", { name: "Add to project" })));
    expect((await open()).disabled).toBe(true);
    await press(named("Close"));
    // With others that it lacks, it can have those.
    await press(named("Select"));
    await press(named("Select all"));
    await press(named("Add to project"));
    const book = await open();
    expect(book.disabled).toBe(false);
    expect(book.textContent).toContain("1 already added");
  });

  it("is deleted only once every project has been read, so it can't come back from one", async () => {
    const view = render(<RecipeLibrary {...base} loadingMore />);
    await press(named("More actions for Pie"));
    await act(async () => void fireEvent.click(screen.getByRole("menuitem", { name: "Delete" })));
    await press(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(remove).not.toHaveBeenCalled();
    await act(async () => view.rerender(<RecipeLibrary {...base} />));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    expect(remove.mock.calls[0]![0].map((row) => row.title)).toEqual(["Pie"]);
  });
});

it("selects several: the bar is there from the press, with nothing to act on, until its X", async () => {
  render(<RecipeLibrary {...base} />);
  await press(named("Select"));
  expect(screen.getByRole("status").textContent).toMatch(/^0 /);
  for (const name of ["Print", "Add to project", "More actions"]) expect((named(name) as HTMLButtonElement).disabled).toBe(true);
  // The pressed button is gone: a keyboard goes on from the bar.
  expect(document.activeElement).toBe(named("Select all"));
  await press(named("Select all"));
  expect((named("Print") as HTMLButtonElement).disabled).toBe(false);
  await press(named("Stop selecting"));
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(document.activeElement).toBe(named("Select"));
  // Nothing stays ticked for the next time.
  await press(named("Select"));
  expect(screen.getByRole("status").textContent).toMatch(/^0 /);
});

it("selects several: Select all in a search takes only what it found, kept as the search changes", async () => {
  const view = render(<RecipeLibrary {...base} />);
  await press(named("Select"));
  view.rerender(<RecipeLibrary {...base} query="pie" />);
  await press(named("Select all"));
  view.rerender(<RecipeLibrary {...base} query="soup" />);
  expect(screen.getByRole("status").textContent).toBe("1 selected, 1 not shown");
  await press(screen.getByRole("checkbox", { name: "Soup" }));
  await press(named("Print"));
  expect(started()).toEqual([[["Soup", "Pie"], "print"]]);
});

it("keeps a recipe ticked when its project's copy arrives under another name", async () => {
  const view = render(<RecipeLibrary {...base} />);
  await press(named("Select"));
  await press(screen.getByRole("checkbox", { name: "Pie" }));
  const moved = base.rows.map((row) => (row.title === "Pie" ? { ...row, key: "p_book_1" } : row));
  view.rerender(<RecipeLibrary {...base} rows={moved} />);
  expect(screen.getByRole("checkbox", { name: "Pie" }).getAttribute("aria-checked")).toBe("true");
});

it("draws a big collection a part at a time, and still selects all of it", async () => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  render(<RecipeLibrary {...base} rows={rows(...Array.from({ length: 1200 }, (_, at) => `Recipe ${at}`))} />);
  expect(screen.getAllByRole("listitem").length).toBeLessThan(100);
  await press(named("Select"));
  await press(named("Select all"));
  await press(named("Print"));
  expect(start.mock.calls[0]![0]).toHaveLength(1200);
  vi.unstubAllGlobals();
});
