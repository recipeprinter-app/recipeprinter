// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
 * Recipe apps lists Paprika and CookPilot, and a cook with any other app met a
 * dead end (customer experience audit, 2026-12-30). The row under the list
 * opens the tab each of its recipes can come in by.
 */
describe("Using a different app?", () => {
  it("opens the paste box, and isn't added to a Paprika page's own row", { timeout: 30_000 }, async () => {
    panel();
    const row = (await screen.findByText(/Using a different app\?/, {}, { timeout: 20_000 })).parentElement!;
    expect(within(row).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Paste a link",
      "Paste the text",
      "Add a screenshot or PDF",
    ]);
    fireEvent.click(within(row).getByRole("button", { name: "Paste the text" }));
    expect(screen.getByRole("textbox").tagName).toBe("TEXTAREA");
    cleanup();

    panel("paprika");
    await screen.findByText("Open your Paprika export", {}, { timeout: 20_000 });
    expect(screen.queryByText(/Using a different app\?/)).toBeNull();
  });
});
