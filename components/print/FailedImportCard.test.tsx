// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FailedImportCard } from "@/components/print/FailedImportCard";
import { otherWaysFor } from "@/lib/importFailureReason";
import type { ImportFailureCode, QueueItem } from "@/types/recipe";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
afterEach(cleanup);

/**
 * An error that recommends a next step has a button for it
 * (docs/product-principles.md, 4). 21 people in 30 days were told to paste a
 * caption's recipe and given only "Try another way".
 */
describe("a failed import's buttons are the ways its sentence names", () => {
  const buttonsFor = (cause: { reason?: string; code?: ImportFailureCode }, extra: Partial<QueueItem> = {}) => {
    const onTryAnotherWay = vi.fn();
    const otherWays = otherWaysFor({ code: "unknown", link: true, ...cause });
    const item = { id: "f", method: "url", source: "example.com", status: "error", addedAt: 0, otherWays, ...extra } as QueueItem;
    render(<FailedImportCard item={item} onTryAnotherWay={onTryAnotherWay} />);
    const buttons = screen.getAllByRole("button");
    const names = buttons.map((button) => button.textContent);
    for (const button of buttons) fireEvent.click(button);
    cleanup();
    return { names, opened: onTryAnotherWay.mock.calls.map(([way]) => way) };
  };
  const paste = "Paste the recipe";
  const screenshot = "Import a screenshot";

  it("by CookPilot's cause", () => {
    expect(buttonsFor({ reason: "no-recipe-in-caption" })).toEqual({ names: [paste, screenshot], opened: ["text", "image"] });
    expect(buttonsFor({ reason: "recipe-in-video" })).toEqual({ names: [screenshot, paste], opened: ["image", "text"] });
    expect(buttonsFor({ reason: "facebook-share-link-unresolved" }).names).toEqual([paste]);
    for (const reason of ["caption-unreadable", "post-has-no-caption", "facebook-login-required", "paywall", "site-refused"]) {
      expect(buttonsFor({ reason }).names, reason).toEqual([paste, screenshot]);
    }
    // Their sentences ask for the link again, not the text.
    for (const reason of ["page-not-found", "tiktok-not-a-post", "ai-unavailable", "constructor"]) {
      expect(buttonsFor({ reason, code: "blocked" }), reason).toEqual({ names: ["Try another way"], opened: [undefined] });
    }
  });

  it("by our own bucket for a link that failed with no cause", () => {
    expect(buttonsFor({ code: "blocked" }).names).toEqual([paste, screenshot]);
    expect(buttonsFor({ code: "timeout" }).names).toEqual([paste]);
    for (const code of ["not_found", "network", "rate_limited"] as const) expect(buttonsFor({ code }).names, code).toEqual(["Try another way"]);
    expect(buttonsFor({ code: "meter_unavailable" }, { errorCode: "meter_unavailable", originalUrl: "https://example.com" }).names).toEqual(["Try again"]);
  });
});
