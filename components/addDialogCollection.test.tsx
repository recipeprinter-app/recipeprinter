// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { AddRecipeDialog } from "@/components/AddRecipeDialog";
import { Dialog } from "@/components/Dialog";
import { CollectRecipesContext } from "@/components/import/CollectRecipesContext";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/components/CookPilotAuth", () => ({ useCookPilotAuth: () => ({ user: null, ready: true, proEntitled: false }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/print", useSearchParams: () => new URLSearchParams() }));

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

/** The page with a collection made, its Add recipes window open. */
function Page({ onClose }: { onClose: () => void }) {
  const [on, setOn] = useState(false);
  return (
    <CollectRecipesContext.Provider
      value={{
        open: () => setOn(true),
        opening: false,
        page: on
          ? (closeWindow) => (
              <Dialog onClose={() => setOn(false)} label="Collection" portal>
                <button onClick={closeWindow}>Added</button>
              </Dialog>
            )
          : null,
        close: () => setOn(false),
        started: true,
        locked: false,
        waitingCount: 1,
      }}
    >
      <AddRecipeDialog
        open
        onClose={onClose}
        items={[]}
        onAddUrl={() => {}}
        onAddImageFiles={() => {}}
        onAddText={() => {}}
        onAddReadyRecipes={() => 0}
        lastSource="url"
        onSourceUsed={() => {}}
      />
    </CollectRecipesContext.Provider>
  );
}

it("opens the collection over it: Escape goes back to what was typed, adding from it closes both", () => {
  const onClose = vi.fn();
  render(<Page onClose={onClose} />);
  const link = () => document.querySelector<HTMLInputElement>(".rp-import-panel input")!;
  const card = () => screen.getByRole("button", { name: /1 recipe ready/ });
  fireEvent.change(link(), { target: { value: "https://example.com/pie" } });

  fireEvent.click(card());
  expect(screen.getByRole("dialog", { name: "Collection" })).toBeTruthy();

  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog", { name: "Collection" })).toBeNull();
  expect(link().value).toBe("https://example.com/pie");
  expect(document.activeElement).toBe(card());

  fireEvent.click(card());
  fireEvent.click(screen.getByText("Added"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("offers collecting while choosing a way in, never inside an app", async () => {
  render(<Page onClose={() => {}} />);
  const card = () => screen.queryByRole("button", { name: /1 recipe ready/ });
  const press = (name: RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0]!);
  for (const tab of [/^Link$/, /^Photo$/, /^Text$/, /^Apps$/]) {
    press(tab);
    expect(card(), String(tab)).toBeTruthy();
  }

  fireEvent.click(await screen.findByRole("button", { name: /^Paprika/ }));
  await waitFor(() => expect(card()).toBeNull());

  press(/^Apps$/);
  await waitFor(() => expect(card()).toBeTruthy());
});
