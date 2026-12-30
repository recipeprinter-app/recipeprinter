// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({
  uid: "cook" as string,
  ownsStudio: false,
  /** Set to hold the plan read open, as a slow connection does. */
  gate: null as Promise<void> | null,
  profileFails: false,
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({
    authStateReady: () => Promise.resolve(),
    get currentUser() {
      return { uid: account.uid, isAnonymous: false };
    },
  }),
}));
vi.mock("@/lib/recipePrinterPurchases", () => ({
  loadRecipePrinterCustomerInfo: async () => {
    await account.gate;
    return { ownsStudio: account.ownsStudio };
  },
  hasProEntitlement: () => false,
  hasStudioEntitlement: (info: { ownsStudio: boolean }) => info.ownsStudio,
}));
vi.mock("@/lib/recipePrinterUserProfile", () => ({
  loadRecipePrinterUserProfile: async () => {
    if (account.profileFails) throw new Error("offline");
    return { mirroredEntitlements: null, syncedAtMs: null, firstCookbookGrantedAt: null };
  },
}));
vi.mock("@/lib/proAccessFallback", () => ({
  resolveEffectiveCustomerInfo: ({ liveCustomerInfo }: { liveCustomerInfo: unknown }) => ({ customerInfo: liveCustomerInfo }),
}));
vi.mock("@/lib/blackFriday", () => ({
  isBlackFridayLive: () => false,
  sitsOutTheSale: () => false,
  wasProBeforeBlackFriday: () => false,
}));

import { StudioCookbookPrice } from "@/components/StudioCookbookPrice";
import { rememberCookPilotSignedIn } from "@/lib/cookPilotSession";

const MEMBER = /Included in your Studio plan/;
const PRICE = /\$9\.99/;

/** What a cook can read: the words holding the line's space don't count. */
function readable(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("[aria-hidden='true']").forEach((node) => node.remove());
  return copy.textContent ?? "";
}
/** Lets the plan read, and the dynamic import in front of it, finish. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

beforeEach(() => {
  localStorage.clear();
  Object.assign(account, { uid: "cook", ownsStudio: false, gate: null, profileFails: false });
});
afterEach(cleanup);

/* The line used to be blank, then push the page down, on every visit to the
   Cookbook tab while a signed-in cook's plan was read again. */
describe("StudioCookbookPrice", () => {
  for (const variant of ["line", "short", "box"] as const) {
    for (const ownsStudio of [true, false]) {
      it(`${variant}: ${ownsStudio ? "a member" : "a non-member"} waits once, then sees the line at once`, async () => {
        rememberCookPilotSignedIn(true);
        account.ownsStudio = ownsStudio;
        const words = ownsStudio ? MEMBER : PRICE;

        // First time: nothing to read, but the space is held.
        const first = render(<StudioCookbookPrice variant={variant} />);
        expect(readable(first.container)).toBe("");
        expect(first.container.textContent).not.toBe("");
        await settle();
        expect(readable(first.container)).toMatch(words);
        first.unmount();

        // Back on the tab, with the plan read still out.
        account.gate = new Promise(() => {});
        expect(readable(render(<StudioCookbookPrice variant={variant} />).container)).toMatch(words);
      });
    }
  }

  it("corrects the remembered answer when the plan has changed", async () => {
    rememberCookPilotSignedIn(true);
    const first = render(<StudioCookbookPrice variant="line" />);
    await settle();
    first.unmount();
    account.ownsStudio = true;
    const { container } = render(<StudioCookbookPrice variant="line" />);
    expect(readable(container)).toMatch(PRICE);
    await settle();
    expect(readable(container)).toMatch(MEMBER);
  });

  it("keeps a member's line when a later read fails, and shows the price when the first one does", async () => {
    rememberCookPilotSignedIn(true);
    account.ownsStudio = true;
    const first = render(<StudioCookbookPrice variant="line" />);
    await settle();
    first.unmount();
    account.profileFails = true;
    const later = render(<StudioCookbookPrice variant="line" />);
    await settle();
    expect(readable(later.container)).toMatch(MEMBER);
    later.unmount();

    localStorage.clear();
    rememberCookPilotSignedIn(true);
    const fresh = render(<StudioCookbookPrice variant="line" />);
    await settle();
    expect(readable(fresh.container)).toMatch(PRICE);
  });

  it("forgets the answer at sign-out, so the next account never starts from it", async () => {
    rememberCookPilotSignedIn(true);
    account.ownsStudio = true;
    render(<StudioCookbookPrice variant="line" />);
    await settle();
    cleanup();

    rememberCookPilotSignedIn(false);
    const signedOut = render(<StudioCookbookPrice variant="line" />);
    expect(readable(signedOut.container)).toMatch(PRICE);
    signedOut.unmount();

    rememberCookPilotSignedIn(true);
    account.gate = new Promise(() => {});
    expect(readable(render(<StudioCookbookPrice variant="line" />).container)).toBe("");
  });
});
