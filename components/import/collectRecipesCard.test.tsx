// @vitest-environment jsdom
import { StrictMode } from "react";
import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CollectRecipesCard } from "@/components/import/CollectRecipes";
import { CollectRecipesContext, type CollectRecipesEntry } from "@/components/import/CollectRecipesContext";

const settle = () => new Promise((done) => setTimeout(done, 0));
const entry = (close: () => void): CollectRecipesEntry => ({
  open: () => {}, opening: true, page: null, close, started: false, locked: true, waitingCount: 0,
});

/** `/print?add=collect` opens Add recipes with the form already loading. */
test("the form goes on opening when its card is drawn, and stops when Add recipes closes", async () => {
  const close = vi.fn();
  const view = render(
    <StrictMode>
      <CollectRecipesContext.Provider value={entry(close)}>
        <CollectRecipesCard />
      </CollectRecipesContext.Provider>
    </StrictMode>,
  );
  await settle();
  expect(close).not.toHaveBeenCalled();
  view.unmount();
  await settle();
  expect(close).toHaveBeenCalled();
});
