// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { sendEmailCode, entry } = vi.hoisted(() => ({
  sendEmailCode: vi.fn(async () => ({ status: "sent", hasPassword: false })),
  entry: { accept: null as null | ((result: unknown, ms: number) => Promise<void>) },
}));
vi.mock("@/lib/emailCode", () => ({ sendEmailCode, normalizeEmail: (email: string) => email }));
vi.mock("@/lib/firebase/client", () => ({ getFirebaseAuth: () => ({}) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/components/CookPilotAuth", () => ({
  refreshCookPilotAuthUser: vi.fn(),
  sendCookPilotPasswordReset: vi.fn(),
  EmailCodeEntry: ({ onAccepted }: { onAccepted: (result: unknown, ms: number) => Promise<void> }) => {
    entry.accept = onAccepted;
    return <p>code screen</p>;
  },
}));
vi.mock("firebase/auth", () => ({
  EmailAuthProvider: { credential: vi.fn() },
  reauthenticateWithCredential: vi.fn(),
  signInWithCustomToken: vi.fn(async () => ({ user: { fresh: true } })),
  updatePassword: vi.fn(),
}));

import { updatePassword, type User } from "firebase/auth";
import { AccountPassword } from "@/components/AccountPassword";

afterEach(cleanup);

it("saves the password after a code when they signed in too long ago for Firebase to take it", async () => {
  vi.mocked(updatePassword)
    .mockRejectedValueOnce(Object.assign(new Error(), { code: "auth/requires-recent-login" }))
    .mockResolvedValueOnce(undefined);
  const user = { email: "cook@example.com", emailVerified: true, providerData: [] } as unknown as User;
  render(<AccountPassword user={user} />);
  fireEvent.click(screen.getByRole("button", { name: "Add a password" }));
  const field = document.getElementById("account-new-password") as HTMLInputElement;
  fireEvent.change(field, { target: { value: "a-good-password" } });
  fireEvent.submit(field.closest("form")!);
  await waitFor(() => screen.getByText("code screen"));
  expect(sendEmailCode).toHaveBeenCalledWith("cook@example.com");

  await act(async () => entry.accept!({ status: "ok", token: "t", created: false }, 1));
  // On the renewed sign-in, with what they typed the first time.
  expect(updatePassword).toHaveBeenLastCalledWith({ fresh: true }, "a-good-password");
  expect(screen.queryByText("code screen")).toBeNull();
});
