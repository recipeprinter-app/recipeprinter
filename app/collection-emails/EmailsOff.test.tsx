// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EmailsOff } from "@/app/collection-emails/EmailsOff";

const calls = vi.hoisted(() => ({ off: vi.fn(), track: vi.fn() }));
vi.mock("@/lib/collections", () => ({ turnOffCollectionEmails: calls.off }));
vi.mock("@/lib/analytics", () => ({ track: calls.track }));
afterEach(cleanup);

it("turns them off on a press, never on opening, and says when it didn't", async () => {
  window.history.replaceState(null, "", "/collection-emails#the-token");
  calls.off.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(true);
  render(<EmailsOff />);
  expect(calls.off).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(calls.track).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button"));
  await screen.findByRole("link");
  expect(calls.off.mock.calls).toEqual([["the-token"], ["the-token"]]);
  expect(calls.track).toHaveBeenCalledTimes(1);

  // Its collection was deleted: not a success, and nothing to try again.
  cleanup();
  calls.off.mockResolvedValueOnce(false);
  render(<EmailsOff />);
  fireEvent.click(screen.getByRole("button"));
  await screen.findByRole("link");
  expect(calls.track).toHaveBeenCalledTimes(1);
});
