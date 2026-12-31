// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/CookPilotAuth", () => ({ useCookPilotAuth: () => ({ user: null, ready: true }) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

import { ImportPanel } from "@/components/ImportPanel";

afterEach(cleanup);

const panel = (primarySource?: "paprika") =>
  render(
    <ImportPanel
      items={[]}
      initialMode="apps"
      showAllModes
      primarySource={primarySource}
      onAddUrl={() => {}}
      onAddImageFiles={() => {}}
      onAddText={() => {}}
      onAddReadyRecipes={() => 0}
    />,
  );

/**
 * The other ways in are listed once: by the tabs, or by the row of buttons on
 * the Paprika pages, which have no tabs. Recipe apps on the home page showed
 * such a row directly under the tabs it repeated (Amelia, 2026-12-30).
 */
describe("the other ways to add a recipe", () => {
  it.each([
    { page: "with tabs", primarySource: undefined, ready: "Bring recipes from", tabs: true },
    { page: "without tabs", primarySource: "paprika" as const, ready: "Open your Paprika export", tabs: false },
  ])("are listed once $page", { timeout: 30_000 }, async ({ primarySource, ready, tabs }) => {
    panel(primarySource);
    await screen.findByText(ready, {}, { timeout: 20_000 });
    expect(screen.queryAllByRole("group", { name: "Import source" })).toHaveLength(tabs ? 1 : 0);
    for (const way of [/link/i, /text/i, /photo|screenshot/i]) {
      expect(screen.getAllByRole("button", { name: way })).toHaveLength(1);
    }
  });
});
