import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";

/**
 * A gift code is worth what the gift cost, to whoever has it. The card's QR code opens
 * /redeem/<code>, and everything that records a page's address (PostHog, the ad tags, the browser's
 * own history) kept the code with it. The link now moves it somewhere no script on the page can read.
 */
const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.value ? { value: jar.value } : undefined) }) }));
vi.mock("@/components/gift/RedeemPage", () => ({ RedeemPage: () => null }));

import { GET } from "@/app/redeem/[code]/route";
import RedeemRoute from "@/app/redeem/page";

const open = (code: string) =>
  GET(new NextRequest(`https://recipeprinter.com/redeem/${code}`), { params: Promise.resolve({ code }) });
const codeShown = async (search: Record<string, string>) =>
  (await RedeemRoute({ searchParams: Promise.resolve(search) })).props.initialCode;

test("a gift link opens the gift without its code in the address, or anywhere a script can read", async () => {
  for (const written of ["ABCD2345", "abcd-2345"]) {
    const answer = await open(written);
    const landed = answer.headers.get("location")!;
    expect(landed, "stays on the host the cook opened").toMatch(/^\/redeem/);
    expect(landed).not.toMatch(/ABCD-?2345/i);
    expect(answer.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(answer.headers.get("cache-control")).toBe("no-store");

    jar.value = answer.cookies.getAll()[0].value;
    expect(await codeShown(Object.fromEntries(new URL(landed, "https://any.example").searchParams))).toBe("ABCD2345");
    // Someone typing in a different card starts with an empty box.
    expect(await codeShown({})).toBe("");
  }
});

test("a link that isn't a code opens the box to type one in", async () => {
  const answer = await open("nonsense");
  expect(answer.headers.get("location")).toBe("/redeem");
  expect(answer.headers.get("set-cookie")).toBeNull();
});
