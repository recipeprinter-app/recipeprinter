// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The emailed-code sign-in form. Reported 2026-10-18 on a password account:
 * going to "Use my password instead" and back with "Email me a code instead"
 * mailed a second code, which replaced the first, so the code in the first
 * email (still valid) was refused; and the refusal then vanished from the
 * screen without a second try reaching the server.
 */

const { startEmailSignIn, sendEmailCode, verifyEmailCode, runtime } = vi.hoisted(() => ({
  startEmailSignIn: vi.fn(),
  sendEmailCode: vi.fn(),
  verifyEmailCode: vi.fn(),
  runtime: { production: false },
}));
vi.mock("@/lib/appEnvironment", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/appEnvironment")>()),
  isProductionRuntime: () => runtime.production,
}));

vi.mock("@/lib/emailCode", async () => {
  const pending = await import("@/lib/emailCodePending");
  return {
    ...pending,
    normalizeEmail: (email: string) => email.trim().toLowerCase(),
    startEmailSignIn,
    sendEmailCode,
    verifyEmailCode,
  };
});
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({ currentUser: null, authStateReady: () => Promise.resolve() }),
  firebaseConfigured: () => true,
}));
vi.mock("@/lib/firebase/functions", () => ({ getFns: () => ({}) }));
vi.mock("@/lib/firebase/recipePrinterAccount", () => ({ ensureRecipePrinterAccount: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), syncAnalyticsIdentity: vi.fn() }));
vi.mock("firebase/auth", () => {
  class Provider {
    static PROVIDER_ID = "google.com";
    addScope() {}
  }
  return {
    GoogleAuthProvider: Provider,
    OAuthProvider: Provider,
    browserPopupRedirectResolver: {},
    sendPasswordResetEmail: vi.fn(),
    getRedirectResult: vi.fn(),
    onAuthStateChanged: vi.fn(() => () => {}),
    signInWithCustomToken: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    createUserWithEmailAndPassword: vi.fn(),
    updatePassword: vi.fn(),
  };
});

import { signInWithCustomToken } from "firebase/auth";
import { CookPilotLoginForm } from "@/components/CookPilotAuth";
import { rememberPendingCode } from "@/lib/emailCodePending";
import { resetWokenFunctionsForTest } from "@/lib/wakeFunctions";

let now = Date.parse("2026-10-18T12:18:57Z");

beforeEach(() => {
  now = Date.parse("2026-10-18T12:18:57Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
  sessionStorage.clear();
  localStorage.clear();
  sendEmailCode.mockReset().mockResolvedValue({ status: "sent", hasPassword: true });
  startEmailSignIn.mockReset().mockResolvedValue({ status: "sent", hasPassword: true });
  verifyEmailCode.mockReset().mockResolvedValue({ status: "wrong", attemptsLeft: 4 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const codeField = () => screen.getByRole("textbox", { name: /6-digit code/ });

describe("email code sign-in, password account", () => {
  it("keeps the first code working when they visit the password step and come back, and keeps a refusal on screen", async () => {
    render(<CookPilotLoginForm title="Sign in" body="" onAuthenticated={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Email" }), { target: { value: "cook@example.com" } });
    fireEvent.submit(screen.getByRole("textbox", { name: "Email" }).closest("form")!);
    await waitFor(() => codeField());

    // Every gap a cook might take on the password step, all within the code's 10 minutes.
    for (const awayMs of [5_000, 49_000, 9 * 60_000]) {
      fireEvent.click(screen.getByRole("button", { name: "Use my password instead" }));
      now += awayMs;
      fireEvent.click(screen.getByRole("button", { name: "Email me a code instead" }));
      await waitFor(() => codeField());
      expect(sendEmailCode).not.toHaveBeenCalled();
      now -= awayMs;
    }

    // A refused code stays refused on screen until they change the digits.
    await act(async () => {
      fireEvent.change(codeField(), { target: { value: "856980" } });
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    fireEvent.change(codeField(), { target: { value: "" } });
    fireEvent.change(codeField(), { target: { value: "abc" } });
    expect(screen.queryByRole("alert")).not.toBeNull();
    fireEvent.change(codeField(), { target: { value: "3" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// 2026-11-03: email-code sign-ins took 4 to 13 seconds after the code was
// entered. The code check was asleep: 4.6s to answer cold, 0.14s running.
describe("email code sign-in, speed", () => {
  it("starts the code check before the code is entered, however the code screen is reached", async () => {
    runtime.production = true;
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "cookpilot-test");
    try {
      for (const arrival of ["typed their email", "came back from their email app"] as const) {
        resetWokenFunctionsForTest();
        sessionStorage.clear();
        localStorage.clear();
        const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null));
        if (arrival === "came back from their email app") {
          rememberPendingCode({ email: "cook@example.com", hasPassword: false, sentAtMs: now });
        }
        render(<CookPilotLoginForm title="Sign in" body="" onAuthenticated={() => {}} />);
        if (arrival === "typed their email") {
          fireEvent.change(screen.getByRole("textbox", { name: "Email" }), { target: { value: "cook@example.com" } });
          fireEvent.submit(screen.getByRole("textbox", { name: "Email" }).closest("form")!);
        }
        await waitFor(() => codeField());

        const woken = fetchSpy.mock.calls.map(([url]) => String(url));
        expect(woken.some((url) => url.endsWith("/recipePrinterEmailCodeVerify")), arrival).toBe(true);
        expect(verifyEmailCode).not.toHaveBeenCalled();
        cleanup();
        fetchSpy.mockRestore();
      }
    } finally {
      runtime.production = false;
      vi.unstubAllEnvs();
    }
  });
});

const submitEmail = (email: string) => {
  fireEvent.change(screen.getByRole("textbox", { name: "Email" }), { target: { value: email } });
  fireEvent.submit(screen.getByRole("textbox", { name: "Email" }).closest("form")!);
};
const enterRightCode = () =>
  act(async () => {
    fireEvent.change(codeField(), { target: { value: "123456" } });
  });

describe("which step follows the email", () => {
  it("asks each kind of account for what it has, and mails a code only on request", async () => {
    for (const [status, field] of [["new", "new-password"], ["password", "current-password"]] as const) {
      startEmailSignIn.mockResolvedValue({ status });
      const { container } = render(<CookPilotLoginForm title="Sign in" body="" onAuthenticated={() => {}} />);
      submitEmail("first@example.com");
      await waitFor(() => expect(container.querySelector(`[autocomplete="${field}"]`), status).not.toBeNull());
      expect(sendEmailCode).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Email me a code instead" }));
      await waitFor(() => codeField());
      expect(sendEmailCode).toHaveBeenLastCalledWith("first@example.com");

      // A different address has had no code, however recent the last one was.
      fireEvent.click(screen.getByRole("button", { name: "Change email" }));
      submitEmail("second@example.com");
      fireEvent.click(await screen.findByRole("button", { name: "Email me a code instead" }));
      await waitFor(() => expect(sendEmailCode).toHaveBeenLastCalledWith("second@example.com"));
      cleanup();
      localStorage.clear();
      sendEmailCode.mockClear();
    }
  });
});

describe("the offer of a password after a code", () => {
  const ok = { status: "ok", token: "t", created: false };
  const create = "Create a password";
  const code = "Use the code";
  it.each([
    ["no password, chose to create one", { hasPassword: false, offer: true, removed: false, choose: create }, true],
    ["no password, chose the code", { hasPassword: false, offer: true, removed: false, choose: code }, false],
    ["no password, back from their email app", { hasPassword: false, offer: true, removed: false, choose: null }, true],
    ["a password already", { hasPassword: true, offer: true, removed: false, choose: null }, false],
    ["no password, chose to create one on the way to checkout", { hasPassword: false, offer: false, removed: false, choose: create }, true],
    ["no password, chose the code on the way to checkout", { hasPassword: false, offer: false, removed: false, choose: code }, false],
    ["a password just removed, even at checkout", { hasPassword: true, offer: false, removed: true, choose: null }, true],
  ])("%s", async (_name, { hasPassword, offer, removed, choose }, asked) => {
    vi.mocked(signInWithCustomToken).mockReset().mockResolvedValue({} as never);
    startEmailSignIn.mockResolvedValue({ status: "sent", hasPassword });
    verifyEmailCode.mockResolvedValue({ ...ok, passwordRemoved: removed });
    const onAuthenticated = vi.fn();
    if (!hasPassword && !choose) rememberPendingCode({ email: "cook@example.com", hasPassword, sentAtMs: now });
    const { container, unmount } = render(<CookPilotLoginForm title="Sign in" body="" onAuthenticated={onAuthenticated} offerPassword={offer} />);
    if (hasPassword || choose) submitEmail("cook@example.com");
    if (choose) {
      // Nothing to type until they choose, and no password before the code.
      const button = await screen.findByRole("button", { name: choose });
      expect(container.querySelector("input")).toBeNull();
      fireEvent.click(button);
      expect(container.querySelector('[autocomplete="new-password"]')).toBeNull();
    }
    await waitFor(() => codeField());
    await enterRightCode();
    if (!asked) {
      await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1));
      return;
    }
    await waitFor(() => expect(container.querySelector('[autocomplete="new-password"]')).not.toBeNull());
    expect(signInWithCustomToken).not.toHaveBeenCalled();
    // Closed without answering: the code was right, so they're still signed in, once.
    unmount();
    expect(signInWithCustomToken).toHaveBeenCalledTimes(1);
  });
});
