// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/print/state/stores", () => ({ useBookSortStore: () => ({}), useProjectMetaStore: () => ({}) }));

import { useOrganizeMode } from "@/app/print/features/organize/useOrganizeMode";

function Rail() {
  const ref = useRef<HTMLElement | null>(null);
  const { organizeMode, enterOrganizeMode, exitOrganizeMode } = useOrganizeMode({ railScrollRef: ref, itemIdsForSection: () => [], sections: [] });
  return (
    <div className="recipe-print-shell">
      <nav ref={ref}>
        {organizeMode
          ? <button key="back" className="recipe-organize-bar__back" onClick={exitOrganizeMode}>Back to pages</button>
          : <button key="open" className="recipe-page-rail__organize" onClick={enterOrganizeMode}>Organize</button>}
      </nav>
    </div>
  );
}

/* Each button goes as it's pressed, and focus went to the top of the page with
 * it (experience audit, 2026-12-31). */
describe("opening and closing the organizer from the keyboard", () => {
  afterEach(cleanup);

  it("keeps focus on the button that goes back the other way", () => {
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    render(<Rail />);
    for (const [press, lands] of [["Organize", "Back to pages"], ["Back to pages", "Organize"]] as const) {
      const button = screen.getByRole("button", { name: press });
      button.focus();
      fireEvent.click(button);
      expect(document.activeElement).toBe(screen.getByRole("button", { name: lands }));
    }
  });
});
