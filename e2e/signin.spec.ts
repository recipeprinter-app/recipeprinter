import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { PASSWORD, enterEmail, enterPassword, returningUser, signedIn } from "./account";
import { untilHydrated } from "./hydrated";

/**
 * Email sign-in, end to end in the browser: the real sign-in dialog, the real
 * Firebase Auth SDK, against the Auth emulator. CookPilot's emailed-code
 * callables are the local stand-in (stubs/emailCode.mjs), which reads the
 * account from the emulator, so each kind of account gets its own next step. Google and Apple redirect sign-in need real providers and
 * are not covered here.
 */

test("a returning user signs in with their password", async ({ page, request }) => {
  const { email } = await returningUser(request);
  await enterEmail(page, email);
  // Straight to the password, with nothing mailed.
  await enterPassword(page, PASSWORD);
  expect(await lastCode(request, email)).toBeNull();

  await expect(signedIn(page)).toBeVisible();
  await expect(page.getByText("Create an account or sign in")).toHaveCount(0);
});

const STAND_IN = "http://127.0.0.1:3211";
/** The code last mailed to an address, or null when nothing was. */
const lastCode = async (request: APIRequestContext, email: string): Promise<string | null> =>
  (await (await request.get(`${STAND_IN}/last-code?email=${encodeURIComponent(email)}`)).json()).code;
const enterCode = async (page: Page, request: APIRequestContext, email: string) => {
  await expect(page.locator(".code-field__input")).toBeVisible();
  await page.locator(".code-field__input").fill((await lastCode(request, email))!);
};

test("a new cook signs up with a password alone, is never asked to confirm the email, and changes the password", async ({ page, request }) => {
  const email = `new-${crypto.randomUUID()}@example.test`;
  // From Settings, which takes its sign-in dialog away as soon as there's an account.
  await page.goto("/account");
  const signInButton = page.getByRole("main").getByRole("button", { name: "Sign in", exact: true });
  await untilHydrated(signInButton);
  await signInButton.click();
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="email"]').press("Enter");
  await page.locator('input[name="new-password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(signedIn(page)).toBeVisible();
  expect(await lastCode(request, email)).toBeNull();

  // Settings had a Confirm email row (Amelia, 2026-12-30: "we shouldn't have that").
  await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();
  await expect(page.getByText(/confirm (your )?email/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Change password" }).click();
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="new-password"]').fill("another-good-password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Password saved.")).toBeVisible();
});

test("a code takes away a password nobody confirmed the email for, and the owner chooses their own", async ({ page, request, browser }) => {
  const { email } = await returningUser(request);
  await enterEmail(page, email);
  await page.getByRole("button", { name: "Email me a code instead" }).click();
  await enterCode(page, request, email);
  await page.locator('input[name="new-password"]').fill("the-owners-password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(signedIn(page)).toBeVisible();

  // The first password is dead and the owner's works.
  const elsewhere = await (await browser.newContext()).newPage();
  await enterEmail(elsewhere, email);
  await enterPassword(elsewhere, PASSWORD);
  await expect(elsewhere.locator(".field-error")).toBeVisible();
  await enterPassword(elsewhere, "the-owners-password");
  await expect(signedIn(elsewhere)).toBeVisible();
  await elsewhere.context().close();
});

test("an address that isn't one gets our own error, not the browser's bubble", async ({ page }) => {
  const field = page.locator('input[type="email"]').first();
  // The browser's bubble isn't on the page, and it stops the form there: our
  // error only shows if the browser let the form go. The dot-less address is
  // one the browser accepts.
  for (const address of ["not-an-email", "cook@example", "@example.test", ""]) {
    await enterEmail(page, address);
    await expect(page.locator(".field-error")).toBeVisible();
    await field.fill("cook@example.test");
    await expect(page.locator(".field-error")).toHaveCount(0);
  }

  // The app's other form with an address of its own.
  await page.goto("/faq");
  const feedback = page.getByRole("button", { name: "Give feedback" });
  await untilHydrated(feedback);
  await feedback.click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("textarea").fill("The cards print beautifully.");
  await dialog.locator('input[type="email"]').fill("not-an-email");
  await dialog.locator('button[type="submit"]').click();
  await expect(dialog.locator(".field-error")).toBeVisible();
});

test("an account made with a code is welcomed back, and a password is only added after the code", async ({ page, request }, info) => {
  const email = `code-only-${crypto.randomUUID()}@example.test`;
  const made = await request.post("http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1/projects/demo-recipeprinter/accounts", {
    headers: { Authorization: "Bearer owner" },
    data: { email, emailVerified: true },
  });
  expect(made.ok()).toBe(true);
  await enterEmail(page, email);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("welcome-back.png") });
  await page.getByRole("button", { name: "Create a password" }).click();
  await expect(page.locator('input[name="new-password"]')).toHaveCount(0);
  await enterCode(page, request, email);
  await page.locator('input[name="new-password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(signedIn(page)).toBeVisible();
});

test("the sign-in survives a reload", async ({ page, request }) => {
  const { email } = await returningUser(request);
  await enterEmail(page, email);
  await enterPassword(page, PASSWORD);
  await expect(signedIn(page)).toBeVisible();

  await page.reload();

  await expect(signedIn(page)).toBeVisible();
});

test("a wrong password is refused with a message that doesn't blame anyone", async ({ page, request }) => {
  const { email } = await returningUser(request);
  await enterEmail(page, email);
  await enterPassword(page, "not-the-password");

  // Not the only role="alert" on the page (Next's route announcer is one too).
  await expect(
    page.getByRole("alert").filter({ hasText: /That email or password didn.t match an account\./ }),
  ).toBeVisible();
  // Still signed out. (The page behind the open dialog is hidden from queries,
  // so "no account menu" is the check, not "a sign-in button".)
  await expect(signedIn(page)).toHaveCount(0);
});

/**
 * A sign-in for Pro comes back on its code step after the cook leaves to fetch
 * the code, even when they come back to a new tab.
 *
 * Recording 01a261b4 (2026-12-10, Android Chrome): she chose Pro on a landing
 * page, entered her email, left for her mail app, and came back four minutes
 * later to the page loaded afresh. No code step and no plan: both lived in
 * session storage, which a new tab does not have, and the upgrade dialog only
 * mounted when asked for. She chose the plan, typed her email and waited for
 * a code all over again.
 */
// One page with an import box and one with only the header's Upgrade.
for (const path of ["/print-recipe-from-website", "/faq"]) test(`a Pro sign-in from ${path} comes back on its code step in a new tab`, async ({ page, context }) => {
  const email = `new-${crypto.randomUUID()}@example.test`;
  await page.goto(path);
  const upgrade = page.getByRole("button", { name: /^(Upgrade|Claim offer)$/ }).first();
  await untilHydrated(upgrade);
  await upgrade.click();
  await page.getByRole("dialog").filter({ has: page.locator("#pro-upgrade-title") }).getByRole("button", { name: "Get Pro" }).click();
  const field = page.locator('input[type="email"]').first();
  await field.fill(email);
  await field.press("Enter");
  await page.getByRole("button", { name: "Email me a code instead" }).click();
  await expect(page.locator(".code-field__input").first()).toBeVisible();
  // Safari zooms the page into any field under 16px when it takes focus.
  const size = await page.locator(".code-field__input").evaluate((input) => parseFloat(getComputedStyle(input).fontSize));
  expect(size).toBeGreaterThanOrEqual(16);

  // Back from the mail app to a fresh tab.
  const back = await context.newPage();
  await back.goto(path);

  await expect(back.locator(".code-field__input").first()).toBeVisible({ timeout: 15_000 });
  await expect(back.getByText(email)).toBeVisible();
  // The Pro dialog's sign-in, so checkout follows it, not the header's plain one.
  // Its Back goes to the email, and from there to the plans.
  await back.getByRole("button", { name: "Back", exact: true }).click();
  await back.getByRole("button", { name: "Back to plans" }).click();
  await expect(back.locator("#pro-upgrade-title")).toBeVisible();
});
