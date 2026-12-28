// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ResumeUpgradeHost } from "@/components/ResumeUpgradeHost";
import { markAuthRedirectPending } from "@/lib/authRedirect";
import { rememberImportPackIntent } from "@/lib/importPackIntent";
import { rememberProUpgradeIntent } from "@/lib/proUpgradeIntent";

/**
 * An upgrade that stops for sign-in carries on after it, whichever page it was
 * pressed on. On a phone Google and Apple reload the page, and only /pricing
 * and /print looked for the waiting upgrade: signing in from the homepage, a
 * guide or Projects forgot it (Amelia, 2026-12-28). Never a real checkout.
 */
const { auth, buy } = vi.hoisted(() => ({
  auth: { user: null as { uid: string; email: string } | null, tell: new Set<() => void>() },
  buy: { pro: vi.fn(), studio: vi.fn(), pack: vi.fn() },
}));
vi.mock("next/navigation", () => ({ usePathname: () => window.location.pathname }));
vi.mock("@/components/CookPilotAuth", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    CookPilotLoginDialog: () => null,
    useCookPilotAuth: () => ({
      user: useSyncExternalStore(
        (tell) => (auth.tell.add(tell), () => void auth.tell.delete(tell)),
        () => auth.user,
      ),
      ready: true,
    }),
  };
});
vi.mock("@/lib/recipePrinterPurchases", async (real) => ({
  ...(await real<typeof import("@/lib/recipePrinterPurchases")>()),
  loadStripeEarly: () => undefined,
  loadRecipePrinterCustomerInfo: async () => null,
  purchaseRecipePrinterPro: buy.pro,
  purchaseRecipePrinterStudio: buy.studio,
  purchaseRecipePrinterImportPack: buy.pack,
}));
vi.mock("@/lib/importMeter", async (real) => ({
  ...(await real<typeof import("@/lib/importMeter")>()),
  refreshImportUsage: async () => undefined,
}));

const goTo = (path: string) => window.history.replaceState(null, "", path);
/** Google or Apple sends them back: a fresh page, then the account arrives. */
async function comeBackSignedIn() {
  markAuthRedirectPending();
  render(<ResumeUpgradeHost />);
  await act(async () => {
    await vi.dynamicImportSettled();
    auth.user = { uid: "u1", email: "cook@example.test" };
    auth.tell.forEach((tell) => tell());
  });
}

beforeEach(() => {
  for (const checkout of Object.values(buy)) checkout.mockResolvedValue({ cancelled: true, customerInfo: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.user = null;
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const upgrades: [name: string, press: () => void, checkout: typeof buy.pro][] = [
  ["Pro", () => rememberProUpgradeIntent("topbar_button", "annual", "pro"), buy.pro],
  ["Studio", () => rememberProUpgradeIntent("topbar_button", "monthly", "studio"), buy.studio],
  ["an import pack", rememberImportPackIntent, buy.pack],
];
const pages = ["/", "/faq", "/projects", "/pricing?from=email"];

test.each(upgrades.flatMap(([name, press, checkout]) => pages.map((page) => ({ name, page, press, checkout }))))(
  "$name pressed on $page goes on to checkout, once",
  async ({ page, press, checkout }) => {
    goTo(page);
    press();
    await comeBackSignedIn();
    await waitFor(() => expect(checkout).toHaveBeenCalledTimes(1));
    if (checkout !== buy.pack) {
      expect(checkout).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", cycle: checkout === buy.pro ? "annual" : "monthly" }));
    }
    // Spent: the next visit is just a visit.
    cleanup();
    await comeBackSignedIn();
    expect(checkout).toHaveBeenCalledTimes(1);
  },
);

test.each<[string, string, string, () => void]>([
  ["nothing was pressed", "/", "/", () => undefined],
  ["/print resumes its own", "/print", "/print", upgrades[0][1]],
  ["the page they're on isn't where it was pressed", "/pricing", "/", upgrades[0][1]],
])("starts no checkout when %s", async (_why, pressedOn, backOn, press) => {
  goTo(pressedOn);
  press();
  goTo(backOn);
  await comeBackSignedIn();
  await act(async () => void (await new Promise((done) => setTimeout(done, 50))));
  expect(buy.pro).not.toHaveBeenCalled();
});
