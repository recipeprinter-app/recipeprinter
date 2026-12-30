// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordFinishedPrint } from "@/lib/soloPrintCount";

/** The line in Change recipe that says Pro prints several at once: only for a
 *  free cook printing one recipe after another, and never anywhere else. */
const { track, dialog } = vi.hoisted(() => ({ track: vi.fn(), dialog: { swapDialogOpen: true } }));
vi.mock("@/lib/analytics", () => ({ track }));
vi.mock("@/components/ImportPanel", () => ({ ImportPanel: () => <input aria-label="link" />, IMAGE_SUBMIT_LABEL: "Import" }));
vi.mock("@/app/print/state/stores", () => ({
  useAddDialogStore: () => ({ showAddRecipeDialog: true, addDialogFrom: "new", addDialogWelcome: false, ...dialog }),
  useAddTargetStore: () => ({ swapRef: { current: null }, cancelSwap: vi.fn() }),
  useProjectMetaStore: () => ({ meta: { sections: [], lastImportSource: "url" } }),
  useQueueStore: () => ({ items: [] }),
}));
import { AddRecipePane } from "./AddRecipePane";

const open = vi.fn();
const pane = (locked: boolean) => (
  <AddRecipePane savedRecipesSource={null} armSwap={vi.fn()} multiRecipeAddLocked={locked} singleRecipeOnly={locked} openProUpgradeDialog={open} addChapterTarget={undefined} sections={[]} access={{ can: () => false } as never} />
);
/** The dialog loads on demand: what it holds is only settled once it is here. */
const dialogHere = () => waitFor(() => expect(document.querySelector("input[aria-label=link]")).not.toBeNull());
const line = () => document.querySelector<HTMLButtonElement>("[data-several-recipes-line]");
const print = (count: number) => {
  for (let i = 0; i < count; i++) recordFinishedPrint([{ id: `r${i}`, recipe: { title: `Recipe ${i}` } }]);
};

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  dialog.swapDialogOpen = true;
});
afterEach(cleanup);

describe("the several-recipes line in Change recipe", () => {
  it.each([
    { who: "nothing printed yet", printed: 0, locked: true, swapping: true, shown: false },
    { who: "one print, which is just a print", printed: 1, locked: true, swapping: true, shown: false },
    { who: "on to a third recipe", printed: 2, locked: true, swapping: true, shown: true },
    { who: "a longer run", printed: 6, locked: true, swapping: true, shown: true },
    { who: "Pro, or a cookbook, where nothing is locked", printed: 6, locked: false, swapping: true, shown: false },
    { who: "Add recipes, not Change recipe", printed: 6, locked: true, swapping: false, shown: false },
  ])("$who", async ({ printed, locked, swapping, shown }) => {
    print(printed);
    dialog.swapDialogOpen = swapping;
    const { rerender } = render(pane(locked));
    await dialogHere();
    rerender(pane(locked));
    expect(Boolean(line())).toBe(shown);
    const seen = track.mock.calls.filter(([event]) => event === "several_recipes_line_shown");
    expect(seen).toEqual(shown ? [["several_recipes_line_shown", { printed_one_at_a_time: printed }]] : []);
    // Seeing it opens nothing.
    expect(open).not.toHaveBeenCalled();
  });

  it("opens the offer under its own id, and leaves Change recipe as it was", async () => {
    print(2);
    render(pane(true));
    await dialogHere();
    fireEvent.click(line()!);
    expect(open).toHaveBeenCalledExactlyOnceWith("change_recipe");
    expect(document.querySelector(".recipe-add-dialog")).not.toBeNull();
  });
});
