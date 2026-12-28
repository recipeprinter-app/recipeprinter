// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { CookbookWelcomeDialog } from "@/components/CookbookWelcomeDialog";
import { MakeCookbookDialog } from "@/components/print/MakeCookbookDialog";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

// A partner's cookbooks are free, but the welcome and "Make a cookbook"
// still quoted them a price.
test("no cookbook dialog quotes a partner a price", () => {
  const dialogs = [
    () => {
      render(
        <CookbookWelcomeDialog open partner onAddRecipes={vi.fn()} onLookAround={vi.fn()} onClose={vi.fn()} />,
      );
    },
    () => {
      render(
        <MakeCookbookDialog open onClose={vi.fn()} recipeCount={3} price="$15.99" partner onMake={vi.fn()} />,
      );
    },
  ];
  for (const show of dialogs) {
    show();
    expect(document.querySelector(".cookbook-tour__price")).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/\d+\.\d\d/);
    cleanup();
    document.body.innerHTML = "";
  }
});

// Someone with Studio, or a book that already has it, isn't sold it or told a
// preview is free; everyone else sees both.
test("the cookbook welcome prices Studio only for someone without it", () => {
  for (const mode of ["pitch", "included"] as const) {
    render(
      <CookbookWelcomeDialog open studio={{ mode, getStudio: vi.fn() }} onAddRecipes={vi.fn()} onLookAround={vi.fn()} onClose={vi.fn()} />,
    );
    const pitched = mode === "pitch";
    expect(/\d+\.\d\d/.test(document.querySelector("[data-studio-price]")!.textContent!)).toBe(pitched);
    expect(/for free/.test(document.body.textContent!)).toBe(pitched);
    cleanup();
  }
});
