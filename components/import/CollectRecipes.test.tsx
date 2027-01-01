// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CollectRecipesCard } from "@/components/import/CollectRecipes";
import { CollectRecipesContext } from "@/components/import/CollectRecipesContext";

afterEach(cleanup);

it("is new until there is a collection, and crowned without Studio unless recipes wait to be added", () => {
  const cases = [
    { started: false, locked: false, waitingCount: 0, isNew: true, crown: false },
    { started: false, locked: true, waitingCount: 0, isNew: true, crown: true },
    { started: true, locked: false, waitingCount: 0, isNew: false, crown: false },
    { started: true, locked: false, waitingCount: 2, isNew: false, crown: false },
    { started: true, locked: true, waitingCount: 0, isNew: false, crown: true },
    // What was sent is never locked.
    { started: true, locked: true, waitingCount: 2, isNew: false, crown: false },
  ];
  for (const { isNew, crown, ...state } of cases) {
    const open = vi.fn();
    const { container } = render(
      <CollectRecipesContext.Provider value={{ open, opening: false, page: null, close: () => {}, ...state }}>
        <CollectRecipesCard />
      </CollectRecipesContext.Provider>,
    );
    const name = JSON.stringify(state);
    expect(Boolean(container.querySelector(".new-badge")), name).toBe(isNew);
    expect(Boolean(container.querySelector(".pro-badge")), name).toBe(crown);
    // One chip, not two marks.
    expect(Boolean(container.querySelector(".new-badge .pro-badge")), name).toBe(isNew && crown);
    expect(Boolean(container.querySelector(".collect-count")), name).toBe(state.waitingCount > 0);
    fireEvent.click(screen.getByRole("button"));
    expect(open, name).toHaveBeenCalledTimes(1);
    cleanup();
  }
});
