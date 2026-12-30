// @vitest-environment jsdom
import { statSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase/client", () => ({ getFirebaseAuth: () => ({ authStateReady: async () => {} }) }));
vi.mock("@/lib/signInResolver", () => ({ signInResolver: vi.fn(), warmProviderSignIn: vi.fn() }));
vi.mock("@/lib/wakeFunctions", () => ({ warmEmailCodeCheck: vi.fn(), warmEmailCodeSignIn: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), syncAnalyticsIdentity: vi.fn() }));

import { CookPilotLoginDialog } from "@/components/CookPilotAuth";

afterEach(cleanup);

/**
 * The sign-in picture was up to 760 KB and its half of the page stayed blank
 * until it arrived (Amelia, 2026-12-30). Every size of it is light, and a
 * blurred copy inside the page shows meanwhile.
 */
describe("the sign-in picture", () => {
  it("is light at every size, with a stand-in while it loads", () => {
    render(<CookPilotLoginDialog onClose={() => {}} />);
    const art = document.querySelector<HTMLElement>(".sign-in-screen__art")!;
    expect(art.style.backgroundImage).toContain("data:image/");
    const sizes = art.querySelector("source")!.srcset.split(",").map((entry) => entry.trim().split(" ")[0]);
    expect(sizes.length).toBeGreaterThan(1);
    for (const file of sizes) expect(statSync(`public${file}`).size, file).toBeLessThan(300_000);
  });
});
