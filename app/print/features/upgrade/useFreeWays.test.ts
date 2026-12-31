// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { ProUpgradeCopy } from "@/lib/proUpgradeCopy";
import { useFreeWays } from "./useFreeWays";

const { showToast, add } = vi.hoisted(() => ({ showToast: vi.fn(), add: { showAddRecipeDialog: false } }));
// The page's stores, as far as these dialogs read them: an empty job.
vi.mock("@/app/print/state/stores", () => ({
  usePrintJobStore: () => ({ items: [] }),
  useChangeRecipeTipStore: () => ({ pressed: () => {} }),
  usePageDialogsStore: () => ({ setCookbookInsteadOpen: () => {} }),
  useToastStore: () => ({ showToast }),
  useAddDialogStore: () => add,
}));
vi.mock("@/lib/analytics", () => ({ track: () => {} }));

const LOCK_COPY = { title: "lock" } as ProUpgradeCopy;

function ways(trigger: string, { cookbookMode = true } = {}) {
  const revertToFree = vi.fn();
  const openThemes = vi.fn();
  const setShowProUpgradeDialog = vi.fn();
  const swapRecipe = vi.fn();
  const { result } = renderHook(() =>
    useFreeWays({
      changeRecipeRef: { current: () => {} },
      trigger,
      copyFor: () => LOCK_COPY,
      revertToFree,
      openThemes,
      setShowProUpgradeDialog,
      swapRecipe,
      tryAnotherImportWay: vi.fn(),
      printOneOnItsOwn: vi.fn(async () => {}),
      activeRecipeId: null,
      imageLimitFailedIdRef: { current: null },
      signedIn: true,
      jobSaved: true,
      cookbookMode,
    }),
  );
  return { ...result.current, revertToFree, openThemes, setShowProUpgradeDialog, swapRecipe };
}

describe("useFreeWays: carrying on free from a card dialog", () => {
  test("choosing a free theme goes back to one and shows the themes; other free settings don't", () => {
    for (const pickTheme of [true, undefined]) {
      const { takeFreeWay, revertToFree, openThemes } = ways("print_button");
      takeFreeWay({ kind: "revert", label: "", pickTheme });
      expect(revertToFree).toHaveBeenCalledTimes(1);
      expect(openThemes).toHaveBeenCalledTimes(pickTheme ? 1 : 0);
    }
  });

  // Opened over Change recipe, so going back to it must not start it again and
  // drop what was typed. Without it underneath (back from signing in), it opens.
  test("replacing for free returns to an open Change recipe, and opens one that isn't", () => {
    for (const [trigger, underneath, starts] of [["change_recipe", true, 0], ["change_recipe", false, 1], ["add_more_recipes", false, 1]] as const) {
      add.showAddRecipeDialog = underneath;
      const { takeFreeWay, swapRecipe, setShowProUpgradeDialog } = ways(trigger, { cookbookMode: false });
      takeFreeWay({ kind: "swap", label: "" });
      expect(setShowProUpgradeDialog).toHaveBeenCalledWith(false);
      expect(swapRecipe, `${trigger} ${underneath}`).toHaveBeenCalledTimes(starts);
    }
    add.showAddRecipeDialog = false;
  });

  test("keeping the branding closes the dialog, changes nothing, and says it's ready to print only on cards", () => {
    for (const cookbookMode of [false, true]) {
      showToast.mockClear();
      const { takeFreeWay, revertToFree, setShowProUpgradeDialog } = ways("remove_branding", { cookbookMode });
      takeFreeWay({ kind: "keep_branding", label: "" });
      expect(setShowProUpgradeDialog).toHaveBeenCalledWith(false);
      expect(revertToFree).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledTimes(cookbookMode ? 0 : 1);
    }
  });
});
