// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { rememberCookPilotSignedIn } from "@/lib/cookPilotSession";

const ask = vi.hoisted(() => vi.fn());
vi.mock("@/lib/importMeter", async (original) => ({ ...(await original<typeof import("@/lib/importMeter")>()), refreshImportUsage: ask }));
import { useImportUsage } from "@/lib/useImportUsage";

afterEach(cleanup);

/* A new book opened with 12 recipes asked the import meter 20 times at once. */
it("many counts on one page ask once, again after an answer, and again for a new account", async () => {
  let answer = () => {};
  ask.mockImplementation(() => new Promise<void>((resolve) => { answer = resolve; }));
  rememberCookPilotSignedIn(true);
  const counts = Array.from({ length: 5 }, () => renderHook(() => useImportUsage()));
  expect(ask).toHaveBeenCalledTimes(1);
  // Signing out while it is on its way is a different question.
  act(() => rememberCookPilotSignedIn(false));
  expect(ask).toHaveBeenCalledTimes(2);
  await act(async () => answer());
  act(() => rememberCookPilotSignedIn(true));
  expect(ask).toHaveBeenCalledTimes(3);
  counts.forEach((count) => count.unmount());
});
