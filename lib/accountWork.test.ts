// @vitest-environment jsdom
import { expect, test } from "vitest";
import { clearAccountFromBrowser } from "@/lib/accountWork";
import { giftDesignFor, rememberGiftDesign } from "@/lib/gift";

test("signing out leaves no gift codes for the next person at this browser", () => {
  rememberGiftDesign("ABCD2345", "classic");
  clearAccountFromBrowser("cook");
  expect(giftDesignFor("ABCD2345")).toBeNull();
  expect(JSON.stringify({ ...localStorage })).not.toContain("ABCD2345");
});
