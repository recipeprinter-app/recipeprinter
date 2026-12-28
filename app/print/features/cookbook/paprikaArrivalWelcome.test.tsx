// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MutableRefObject } from "react";
import { OWNS_NOTHING } from "@/lib/access/plans";
import { useAddDialogState, usePageDialogsState } from "@/app/print/state/uiState";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/adTags", () => ({ reportCookbookCreated: vi.fn() }));
// The Add dialog's importer pulls in the import backend; it
// only has to say what it was opened on.
vi.mock("@/components/ImportPanel", () => ({
  ImportPanel: ({ initialMode, primarySource }: { initialMode: string; primarySource?: string }) => (
    <p data-testid="importer">{`${initialMode}:${primarySource ?? "every tab"}`}</p>
  ),
}));

// The page's dialog state is the real store's; the rest of the page is still.
const page = vi.hoisted(() => ({ dialogs: null as unknown, add: null as unknown }));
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
  useQueueStore: () => ({ items: [], addReadyRecipes: vi.fn(), addUrl: vi.fn(), addImageFiles: vi.fn(), addText: vi.fn(), remove: vi.fn() }),
  useRecipeChoiceStore: () => ({ recipeChoice: null }),
}));

import { useCookbookBuild } from "@/app/print/features/cookbook/useCookbookBuild";
import { CookbookWelcomePane } from "@/app/print/features/cookbook/CookbookWelcomePane";
import { AddRecipePane } from "@/app/print/features/add";

let startBook: () => void = () => {};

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
        bookRoom={null}
        collectRecipes={null}
      />
    </>
  );
}

/** Starts a new book, goes from its welcome to the Add dialog, and closes
    that, as a cook would after adding. */
async function welcomeToAdd() {
  act(() => startBook());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  fireEvent.click(screen.getByRole("button", { name: "Start adding recipes" }));
  expect(document.querySelector(".cookbook-welcome")).toBeNull();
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

/**
 * A book started from the Paprika cookbook page (`/print?add=paprika`) gets the
 * same welcome as every new book: it used to skip the welcome and open Add
 * recipes instead (Amelia, 2026-12-18). Its one difference is the Add
 * dialog it leads to, which opens on the Paprika import. Only for that arrival's own book: every
 * other book, a later one on the same visit included, opens on the usual tabs.
 */
describe("the cookbook welcome after a Paprika arrival", () => {
  it.each([
    { who: "a Paprika arrival", arrival: "paprika" as const, opensOn: "apps:paprika" },
    { who: "everyone else", arrival: null, opensOn: "url:every tab" },
  ])("shows for $who, its Add dialog on $opensOn", async ({ arrival, opensOn }) => {
    render(<NewBook arrival={{ current: arrival }} />);
    expect(await welcomeToAdd()).toBe(opensOn);

    // Another new book on this visit: the usual tabs.
    expect(await welcomeToAdd()).toBe("url:every tab");
  });
});
