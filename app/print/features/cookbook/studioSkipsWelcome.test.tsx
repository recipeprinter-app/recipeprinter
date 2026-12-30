// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAddDialogState, usePageDialogsState } from "@/app/print/state/uiState";
import { OWNS_NOTHING, type Ownership, type PlanId } from "@/lib/access/plans";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
const page = vi.hoisted(() => ({ dialogs: null as unknown, add: null as unknown, items: [] as unknown[] }));
vi.mock("@/app/print/state/stores", () => ({
  usePageDialogsStore: () => page.dialogs,
  useAddDialogStore: () => page.add,
  useQueueStore: () => ({ items: page.items }),
}));

import { CookbookWelcomePane, type CookbookWelcomePaneProps } from "./CookbookWelcomePane";
import { track } from "@/lib/analytics";

type Account = Pick<CookbookWelcomePaneProps, "owned" | "authReady" | "uid" | "customerInfoStatus" | "profileSettledUid">;
const on = (plan: PlanId): Ownership => ({ ...OWNS_NOTHING, plans: new Set([plan]) });
const signedOut: Account = { owned: OWNS_NOTHING, authReady: true, uid: null, customerInfoStatus: "idle", profileSettledUid: null };
const unread: Account = { ...signedOut, uid: "cook" };
const read = (owned: Ownership): Account => ({ ...unread, owned, customerInfoStatus: "ok" });

let dialogs: ReturnType<typeof usePageDialogsState>;
let add: ReturnType<typeof useAddDialogState>;
function NewBook(account: Account) {
  page.dialogs = dialogs = usePageDialogsState();
  page.add = add = useAddDialogState();
  return <CookbookWelcomePane {...account} cookbookPrice="$15.99" partner={false} cookbookMode cookbookProjectId="new-book" />;
}
/** What a new book opened on. */
const opened = () =>
  document.querySelector(".cookbook-welcome") ? "welcome" : add.showAddRecipeDialog ? "add" : dialogs.showCookbookOfferDialog ? "waiting" : "book";
const start = (account: Account) => {
  const view = render(<NewBook {...account} />);
  act(() => dialogs.setShowCookbookOfferDialog(true));
  return (next: Account) => view.rerender(<NewBook {...next} />);
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  page.items = [];
  vi.mocked(track).mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/**
 * Someone on Studio starting a book goes straight to adding a recipe; everyone
 * else gets the welcome (Amelia, 2026-12-28). A book started from another page
 * loads before the account's plan is read, so it waits for the answer briefly
 * rather than selling Studio to someone who has it.
 */
describe("what a new cookbook opens on", () => {
  it.each([
    { who: "signed out", account: signedOut, opens: "welcome" },
    { who: "Free", account: read(OWNS_NOTHING), opens: "welcome" },
    { who: "Pro", account: read(on("pro")), opens: "welcome" },
    { who: "Studio", account: read(on("studio")), opens: "add" },
    { who: "Studio, from the saved copy while RevenueCat is down", account: { ...unread, owned: on("studio"), customerInfoStatus: "error" as const }, opens: "add" },
  ])("$who: $opens", ({ account, opens }) => {
    start(account);
    expect(opened()).toBe(opens);
    const shown = vi.mocked(track).mock.calls.filter(([event]) => event === "cookbook_welcome_shown");
    expect(shown).toHaveLength(opens === "welcome" ? 1 : 0);
  });

  it.each([
    { plan: "Studio", owned: on("studio"), opens: "add" },
    { plan: "Free", owned: OWNS_NOTHING, opens: "welcome" },
  ])("waits for a signed-in cook's plan, then opens for $plan", ({ owned, opens }) => {
    const settle = start(unread);
    expect(opened()).toBe("waiting");
    settle(read(owned));
    expect(opened()).toBe(opens);
  });

  it("stops waiting for a plan that never comes, and a late answer changes nothing", () => {
    const settle = start(unread);
    act(() => void vi.advanceTimersByTime(2500));
    expect(opened()).toBe("welcome");
    settle(read(on("studio")));
    expect(opened()).toBe("welcome");
  });

  it("opens nothing for Studio over a book that already has a recipe on its way", () => {
    page.items = [{ id: "r1", status: "parsing" }];
    start(read(on("studio")));
    expect(opened()).toBe("book");
  });
});
