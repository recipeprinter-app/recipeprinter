// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import type { PartnerMe, PartnerPayout } from "@/lib/partner";

vi.mock("@/components/seo/CookbookStartButton", () => ({ CookbookStartButton: () => null }));

type Partner = Extract<PartnerMe, { partner: true }>;

function show(status: PartnerPayout["status"] | null, [pendingCents, readyCents, paidCents]: number[]) {
  cleanup();
  const partner: Partner = {
    partner: true,
    perks: { pro: null, cookbooks: null, untilMs: null },
    cookbooksUsed: 0,
    referralLink: "JANE",
    discountCodes: [],
    earning: "active",
    referrals: { accounts: 2, pendingCents, readyCents, paidCents },
    payout: status && { status, country: null },
  };
  const { container } = render(<PartnerDashboard partner={partner} welcome={false} onLinkSaved={async () => {}} />);
  return {
    amounts: [...container.querySelectorAll("dd")].map((row) => row.textContent),
    primary: [...container.querySelectorAll(".btn-primary")].map((button) => button.textContent),
    asksForBank: Boolean(container.querySelector("select")),
  };
}

afterEach(cleanup);

test("lists only money that exists, and asks for a bank account only once there is some", () => {
  expect(show("none", [0, 0, 0])).toMatchObject({ amounts: [], asksForBank: false });
  expect(show("none", [3200, 0, 0])).toMatchObject({ amounts: ["$32.00"], asksForBank: true });
  expect(show("ready", [3200, 6400, 100])).toMatchObject({ amounts: ["$64.00", "$32.00", "$1.00"], asksForBank: false });
  // Refunded after it was paid.
  expect(show("ready", [0, -3200, 3200])).toMatchObject({ amounts: ["-$32.00", "$32.00"] });
});

test("one main button: copying the link, unless their money has nowhere to go", () => {
  const copy = show(null, [3200, 6400, 0]).primary;
  expect(copy).toHaveLength(1);
  for (const status of ["none", "incomplete", "review", "ready", "unsupported"] as const) {
    const { primary } = show(status, [3200, 6400, 0]);
    expect(primary, status).toHaveLength(1);
    expect(primary[0] === copy[0], status).toBe(status !== "none" && status !== "incomplete");
    expect(show(status, [0, 0, 0]).primary, status).toEqual(copy);
  }
});
