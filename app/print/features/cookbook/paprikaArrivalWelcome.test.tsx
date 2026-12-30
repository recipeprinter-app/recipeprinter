// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MutableRefObject } from "react";
import type { QueueItem } from "@/types/recipe";
import { OWNS_NOTHING } from "@/lib/access/plans";
import { useAddDialogState, usePageDialogsState } from "@/app/print/state/uiState";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/adTags", () => ({ reportCookbookCreated: vi.fn() }));
// The Add dialog's importer pulls in the import backend; it
// only has to say what it was opened on.
vi.mock("@/components/ImportPanel", () => ({
  ImportPanel: (props: ImporterProps) => {
    page.importer = props;
    return <p data-testid="importer">{`${props.initialMode}:${props.primarySource ?? "every tab"}`}</p>;
  },
}));

// The page's dialog state is the real store's; the rest of the page is still.
interface ImporterProps {
  initialMode: string;
  primarySource?: string;
  onAddUrl: (url: string) => void;
  onAddText: (text: string) => void;
  onAddImageFiles: (files: File[], label: string) => void;
  onAddReadyRecipes: (recipes: QueueItem[]) => number | Promise<number>;
}
const page = vi.hoisted(() => ({ dialogs: null as unknown, add: null as unknown, importer: null as unknown }));
const projectMeta = new Proxy({ meta: { sections: [], lastImportSource: "url" } } as Record<string, unknown>, {
  // Every setter a no-op; `restoreCookbook` returning nothing makes a new book.
  get: (target, key: string) => (key in target ? target[key] : (target[key] = vi.fn())),
});
vi.mock("@/app/print/state/stores", () => ({
  usePageDialogsStore: () => page.dialogs,
  useAddDialogStore: () => page.add,
  useAddTargetStore: () => ({ swapRef: { current: null }, cancelSwap: vi.fn() }),
  useDeckFocusStore: () => ({ followImportAfterScaffoldRef: { current: false }, setFollowImportTick: vi.fn(), setPendingFocusNavId: vi.fn() }),
  useBookSettingsStore: () => ({ template: "bistro", cardSize: "letter", setCardSize: vi.fn(), setShowPhoto: vi.fn(), setTemplate: vi.fn(), setThemeLooks: vi.fn() }),
  useProjectMetaStore: () => projectMeta,
  usePrintJobStore: () => ({ items: [], removeFromJob: vi.fn() }),
  useQueueStore: () => ({ items: [], addReadyRecipes: vi.fn(async (recipes: unknown[]) => recipes.length), addUrl: vi.fn(), addImageFiles: vi.fn(), addText: vi.fn(), remove: vi.fn() }),
  useRecipeChoiceStore: () => ({ recipeChoice: null }),
}));

import { useCookbookBuild } from "@/app/print/features/cookbook/useCookbookBuild";
import { CookbookWelcomePane } from "@/app/print/features/cookbook/CookbookWelcomePane";
import { AddRecipePane, useSavedRecipesSource } from "@/app/print/features/add";

let startBook: () => void = () => {};
let addSaved: (copies: QueueItem[]) => Promise<number> = async () => 0;

function NewBook({ arrival }: { arrival: MutableRefObject<"paprika" | null> }) {
  page.dialogs = usePageDialogsState();
  page.add = useAddDialogState();
  const { beginCookbookBuild } = useCookbookBuild({
    coverPhotoCandidates: [],
    setCookbookBuilding: vi.fn(),
    activeNavIndexResetRef: { current: null },
    setBookHiddenUntilBuilt: vi.fn(),
    arrivalAddSource: arrival,
  });
  const { savedRecipesSource } = useSavedRecipesSource({ cookPilotUser: null, cookbookProjectId: "new-book" });
  addSaved = savedRecipesSource?.onAdd ?? addSaved;
  startBook = () => beginCookbookBuild({ offerAfter: true });
  return (
    <>
      <CookbookWelcomePane owned={OWNS_NOTHING} authReady uid={null} customerInfoStatus="idle" profileSettledUid={null} cookbookPrice="$15.99" partner={false} cookbookMode cookbookProjectId="new-book" />
      <AddRecipePane
        savedRecipesSource={null}
        armSwap={vi.fn()}
        multiRecipeAddLocked={false}
        singleRecipeOnly={false}
        openProUpgradeDialog={vi.fn()}
        addChapterTarget={undefined}
        sections={[]}
        access={{ can: () => false } as never}
      />
    </>
  );
}

/** The Add dialog loads on demand (lib/loadOnDemand), so its first opening waits for it. */
const dialogArrives = () => act(() => vi.dynamicImportSettled());

/** Starts a new book, goes from its welcome to the Add dialog, and closes
    that, as a cook would after adding. */
async function welcomeToAdd() {
  act(() => startBook());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  fireEvent.click(screen.getByRole("button", { name: "Start adding recipes" }));
  expect(document.querySelector(".cookbook-welcome")).toBeNull();
  await dialogArrives();
  const openedOn = screen.getByTestId("importer").textContent;
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(document.querySelector(".recipe-add-dialog")).toBeNull();
  return openedOn;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Opens Add recipes again, does `then` in it, closes it, and says what it opened on. */
async function addAgain(then?: (importer: ImporterProps) => unknown) {
  act(() => (page.add as ReturnType<typeof useAddDialogState>).setShowAddRecipeDialog(true));
  await dialogArrives();
  const openedOn = screen.getByTestId("importer").textContent;
  await act(async () => void (await then?.(page.importer as ImporterProps)));
  act(() => (page.add as ReturnType<typeof useAddDialogState>).setShowAddRecipeDialog(false));
  return openedOn;
}

const recipe = (method: string) => ({ id: method, method }) as QueueItem;
const PAPRIKA = "apps:paprika";
const USUAL = "url:every tab";

/**
 * A book started from the Paprika cookbook page (`/print?add=paprika`) gets the
 * same welcome as every new book (Amelia, 2026-12-18). Its one difference is
 * Add recipes, which opens on the Paprika import every time, after a reload
 * too, until a recipe comes in some other way (Amelia, 2026-12-29).
 */
describe("Add recipes after a Paprika arrival", () => {
  it("opens on the usual tabs for everyone else", async () => {
    render(<NewBook arrival={{ current: null }} />);
    expect(await welcomeToAdd()).toBe(USUAL);
    expect(await addAgain()).toBe(USUAL);
  });

  it.each<[string, (importer: ImporterProps) => unknown]>([
    ["a link", (importer) => importer.onAddUrl("https://example.com/soup")],
    ["pasted text", (importer) => importer.onAddText("Soup")],
    ["a photo", (importer) => importer.onAddImageFiles([], "Photo")],
    ["another app", (importer) => importer.onAddReadyRecipes([recipe("cookpilot")])],
    ["their own recipes", () => addSaved([recipe("url")])],
  ])("stays on Paprika until a recipe comes from %s", async (_source, importIt) => {
    render(<NewBook arrival={{ current: "paprika" }} />);
    expect(await welcomeToAdd()).toBe(PAPRIKA);
    // Closed with nothing added, then a Paprika import: still Paprika.
    expect(await addAgain((importer) => importer.onAddReadyRecipes([recipe("paprika")]))).toBe(PAPRIKA);

    // A reload, whose arrival has been spent.
    cleanup();
    render(<NewBook arrival={{ current: null }} />);
    expect(await addAgain(importIt)).toBe(PAPRIKA);
    expect(await addAgain()).toBe(USUAL);
  });
});
