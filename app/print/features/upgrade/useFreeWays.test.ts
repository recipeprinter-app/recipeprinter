// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { ProUpgradeCopy } from "@/lib/proUpgradeCopy";
import { useFreeWays } from "./useFreeWays";

const { showToast } = vi.hoisted(() => ({ showToast: vi.fn() }));
// The page's stores, as far as these dialogs read them: an empty job.
vi.mock("@/app/print/state/stores", () => ({
  usePrintJobStore: () => ({ items: [] }),
  useChangeRecipeTipStore: () => ({ pressed: () => {} }),
  usePageDialogsStore: () => ({ setCookbookInsteadOpen: () => {} }),
  useToastStore: () => ({ showToast }),
}));
vi.mock("@/lib/analytics", () => ({ track: () => {} }));

const LOCK_COPY = { title: "lock" } as ProUpgradeCopy;

function ways(trigger: string, { cookbookMode = true } = {}) {
  const revertToFree = vi.fn();
  const openThemes = vi.fn();
  const setShowProUpgradeDialog = vi.fn();
  const { result } = renderHook(() =>
    useFreeWays({
      changeRecipeRef: { current: () => {} },
      trigger,
      copyFor: () => LOCK_COPY,
      revertToFree,
      openThemes,
      setShowProUpgradeDialog,
      swapRecipe: vi.fn(),
      tryAnotherImportWay: vi.fn(),
      printOneOnItsOwn: vi.fn(async () => {}),
      activeRecipeId: null,
      imageLimitFailedIdRef: { current: null },
      signedIn: true,
      jobSaved: true,
      cookbookMode,
    }),
  );
  return { ...result.current, revertToFree, openThemes, setShowProUpgradeDialog };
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
