// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { accessFor, OWNS_NOTHING, type Ownership, type Place } from "@/lib/access/plans";
import { STUDIO_TRIGGERS } from "@/lib/studioUpgradeCopy";
import { useStudioGate, type StudioTool } from "./studioGate";

/**
 * The print page's one Studio gate. The money rules: an unbought book opens
 * the Studio dialog, while a bought book and a Studio member are never stopped.
 */
const TOOLS: StudioTool[] = ["cover", "chapters", "layout"];
const pro: Ownership = { plans: new Set(["pro"]), ownsTheme: () => false };
const studio: Ownership = { plans: new Set(["studio"]), ownsTheme: () => false };
const unboughtBook: Place = { kind: "book", bought: false };
const boughtBook: Place = { kind: "book", bought: true };

function gate(owned: Ownership, place: Place, cookbookMode = true) {
  const openUpgrade = vi.fn();
  const { result } = renderHook(() => useStudioGate());
  result.current.bind({
    access: accessFor(owned, place),
    cookbookMode,
    openUpgrade,
    cookPilotUser: null,
    customerInfo: null,
    closeDialog: vi.fn(),
    showErrorToast: vi.fn(),
  });
  return { ask: result.current.ask, openUpgrade };
}

describe("useStudioGate", () => {
  test("an unbought book opens Studio's dialog on that tool, for Free and Pro alike", () => {
    for (const owned of [OWNS_NOTHING, pro]) {
      for (const tool of TOOLS) {
        const { ask, openUpgrade } = gate(owned, unboughtBook);
        expect(ask(tool)).toBe(false);
        expect(openUpgrade).toHaveBeenCalledWith(STUDIO_TRIGGERS[tool]);
      }
    }
  });

  test("a bought book and a Studio member are never stopped", () => {
    const keeps: [Ownership, Place][] = [
      [OWNS_NOTHING, boughtBook],
      [pro, boughtBook],
      [studio, unboughtBook],
    ];
    for (const [owned, place] of keeps) {
      const { ask, openUpgrade } = gate(owned, place);
      for (const tool of TOOLS) expect(ask(tool)).toBe(true);
      expect(openUpgrade).not.toHaveBeenCalled();
    }
  });

  test("refuses every tool until the page has bound its access, and opens nothing", () => {
    const { result } = renderHook(() => useStudioGate());
    for (const tool of TOOLS) {
      expect(result.current.ask(tool)).toBe(false);
      expect(result.current.gate.has(tool)).toBe(false);
    }
  });

  test("recipe cards never ask", () => {
    const { ask } = gate(OWNS_NOTHING, unboughtBook, false);
    for (const tool of TOOLS) expect(ask(tool)).toBe(true);
  });
});
