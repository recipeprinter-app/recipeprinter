// A browser signed in to the local app as a Studio member (account.mjs), kept
// in a profile folder so each scene doesn't sign in again. Local emulators
// only: never point it at production.
import { chromium } from "playwright";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studioMember } from "./account.mjs";
import { PHOTO_HOST } from "./deck.mjs";

export const D = join(tmpdir(), "cookbook-demo");
export const VIEW = { width: 1200, height: 750 };

export async function openSignedIn(origin, name = "main", scale = 2) {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(origin)) throw new Error("Record on a local dev server only.");
  const profile = join(D, `profile-${name}`);
  fs.rmSync(profile, { recursive: true, force: true });
  fs.mkdirSync(profile, { recursive: true });
  const ctx = await chromium.launchPersistentContext(profile, { viewport: VIEW, deviceScaleFactor: scale, args: [`--force-device-scale-factor=${scale}`] });
  await ctx.addInitScript(() => {
    localStorage.setItem("recipeprinter:deck-swipe-hint:v1", "1");
    localStorage.setItem("rp.signInToSaveHintDismissed", "1");
    localStorage.setItem("rp.giftBanner.dismissed", "1");
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  const member = await studioMember();
  await page.route("**/recipePrinterEmailCodeSend", (route) => route.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify({ result: { status: "sent", hasPassword: true } }) }));
  await page.goto(`${origin}/`);
  const account = page.getByRole("button", { name: "Open account or sign in" });
  await account.waitFor();
  await page.waitForTimeout(2000);
  await account.click();
  await page.getByRole("button", { name: "Continue with email" }).click();
  const email = page.locator('input[type="email"]').first();
  await email.fill(member.email);
  await email.press("Enter");
  await page.getByRole("button", { name: "Use my password instead" }).click();
  await page.locator('input[type="password"]').fill(member.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Open account menu" }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(1000);
  return { ctx, page };
}

export async function openBook(page, url) {
  await page.goto("about:blank");
  await page.goto(url).catch(() => page.waitForTimeout(1500).then(() => page.goto(url)));
  await page.locator(".recipe-page-slide").first().waitFor({ timeout: 30000 });
  await page.addStyleTag({ content: "nextjs-portal, [data-nextjs-toast] { display: none !important; }" });
  await page.waitForTimeout(3500);
}

/** Answer the sample photos' addresses from the folder demoDeck wrote them to. */
export function servePhotos(page, dir) {
  return page.route(`${PHOTO_HOST}/**`, (route) => route.fulfill({ status: 200, contentType: "image/jpeg",
    headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(join(dir, new URL(route.request().url()).pathname.slice(1))) }));
}
