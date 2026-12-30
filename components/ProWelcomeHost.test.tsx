// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { submitPrinterFeedback } = vi.hoisted(() => ({ submitPrinterFeedback: vi.fn() }));
vi.mock("@/lib/feedback", () => ({ submitPrinterFeedback }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { ProWelcomeHost } from "@/components/ProWelcomeHost";
import { announceProWelcome } from "@/lib/proWelcome";

/**
 * The welcome after a purchase or a redeemed gift names the plan that was
 * bought. Buying Studio said "You're on Pro" (Amelia, 2026-12-11), because
 * the welcome only knew one plan.
 */
describe("the welcome names the plan just bought", () => {
  afterEach(cleanup);

  it.each([
    { plan: "pro", gift: false, names: /pro/i, never: /studio/i },
    { plan: "studio", gift: false, names: /studio/i, never: /\bpro\b/i },
    { plan: "pro", gift: true, names: /pro/i, never: /studio/i },
    { plan: "studio", gift: true, names: /studio/i, never: /\bpro\b/i },
  ] as const)("$plan (gift: $gift)", async ({ plan, gift, names, never }) => {
    render(<ProWelcomeHost />);
    act(() => announceProWelcome({ plan, gift }));
    const heading = await screen.findByRole("heading");
    expect(heading.textContent).toMatch(names);
    expect(heading.textContent).not.toMatch(never);
  });
});

/** The welcome asks a buyer one optional question (Amelia, 2026-12-30). */
describe("what almost stopped them from upgrading", () => {
  afterEach(() => {
    cleanup();
    submitPrinterFeedback.mockReset();
  });

  async function welcome(options: Parameters<typeof announceProWelcome>[0]) {
    render(<ProWelcomeHost />);
    act(() => announceProWelcome(options));
    await screen.findByRole("dialog");
  }
  const submit = () => fireEvent.click(document.querySelector("form .btn-primary")!);

  it.each(["pro", "studio"] as const)("one press sends a %s buyer's answer with their plan and closes", async (plan) => {
    // Never answers: closing doesn't wait for the send.
    submitPrinterFeedback.mockReturnValue(new Promise(() => {}));
    await welcome({ plan });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  The price  " } });
    submit();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(submitPrinterFeedback).toHaveBeenCalledOnce();
    const { message, type } = submitPrinterFeedback.mock.calls[0][0];
    expect(type).toBe("other");
    expect(message).toMatch(new RegExp(`\\(${plan}\\)\\n\\nThe price$`, "i"));
  });

  it("closes without sending when nothing is written", async () => {
    await welcome({ plan: "pro" });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "   " } });
    submit();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(submitPrinterFeedback).not.toHaveBeenCalled();
  });

  it("doesn't ask someone who redeemed a gift", async () => {
    await welcome({ plan: "pro", gift: true });
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
