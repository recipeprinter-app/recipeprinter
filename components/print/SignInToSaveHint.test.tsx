// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SignInToSaveHint } from "@/components/print/SignInToSaveHint";

it("points at the avatar once the page asks for it, and not before", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const avatar = document.createElement("button");
  avatar.setAttribute("data-rp-avatar", "");
  avatar.getBoundingClientRect = () => new DOMRect(300, 10, 32, 32);
  document.body.append(avatar);

  const { rerender } = render(<SignInToSaveHint show={false} />);
  expect(screen.queryByRole("status")).toBeNull();
  rerender(<SignInToSaveHint show />);
  expect((await screen.findByRole("status")).textContent).toContain("Sign in to save your cookbook.");
});
