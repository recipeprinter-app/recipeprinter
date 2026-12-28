// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ImportPackOffer } from "@/lib/useImportPackPurchase";
import { ProUpgradePane, type ProUpgradePaneProps } from "./ProUpgradePane";

const { dialog, pack } = vi.hoisted(() => ({
  dialog: vi.fn((_props: { importPack?: unknown }) => null),
  pack: { current: {} as Partial<ImportPackOffer> },
}));
vi.mock("next/dynamic", () => ({ default: () => dialog }));
vi.mock("@/app/print/state/stores", () => ({
  usePageDialogsStore: () => ({ proSignInCycle: undefined }),
  useToastStore: () => ({ showToast: () => {}, showErrorToast: () => {} }),
}));
vi.mock("@/lib/visitorCurrency", () => ({ useVisitorPrices: () => ({ importPack: "$2.99" }) }));
vi.mock("@/lib/useImportPackPurchase", () => ({
  forgetImportPackIntent: () => {},
  useImportPackPurchase: () => ({ price: "$2.99", imports: 25, busy: false, pending: false, onAccount: false, onBuy: () => {}, ...pack.current }),
}));

afterEach(cleanup);

/**
 * Out of free imports in a cookbook, the dialog sold 25 extra imports as it
 * does on recipe cards (Amelia, 2026-12-27: never inside a cookbook). A pack
 * already bought is still theirs to use there.
 */
test("a cookbook never sells an import pack, and still honours one already bought", () => {
  const shown = (cookbookMode: boolean, state: Partial<ImportPackOffer> = {}) => {
    pack.current = state;
    dialog.mockClear();
    const props = {
      showProUpgradeDialog: true,
      cookbookMode,
      proUpgradeTrigger: "import_limit",
      proUpgradeDialogCopy: {},
      upgradeOffer: { plans: ["pro", "studio"], start: "studio", layout: "choice" },
    } as unknown as ProUpgradePaneProps;
    render(<ProUpgradePane {...props} />);
    cleanup();
    return dialog.mock.calls[0]![0].importPack !== undefined;
  };
  expect(shown(false), "recipe cards").toBe(true);
  expect(shown(true), "cookbook").toBe(false);
  expect(shown(true, { onAccount: true }), "cookbook, signed out, imports on the account").toBe(true);
  expect(shown(true, { pending: true }), "cookbook, bought pack on its way").toBe(true);
});
