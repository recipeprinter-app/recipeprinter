// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ProUpgradeDialog } from "@/components/ProUpgradeDialog";
import { CHANGE_RECIPE_TRIGGER, isAddMoreTrigger } from "@/lib/addMoreTrigger";
import { proUpgradeCopy } from "@/lib/proUpgradeCopy";
import type { ProLockReason } from "@/lib/recipePrinterPurchases";
import { STUDIO_TRIGGERS, studioUpgradeCopy } from "@/lib/studioUpgradeCopy";
import { isGeneralUpgradeTrigger, upgradeOfferFor } from "@/lib/upgradeOffer";
import { doorOf, OTHER_DOORS } from "../scripts/upgrade-funnel.mjs";

/**
 * "Selling" in docs/product-principles.md, where a machine can hold it. Which
 * words an offer uses is judgment; that it has a price, a way to say no and a
 * name in the reports isn't.
 */
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/components/CookPilotAuth", () => ({ CookPilotLoginDialog: () => null }));
afterEach(cleanup);

function sourceFiles(): string[] {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return files(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
    });
  return ["app", "components", "lib"].flatMap(files);
}

/** Every door in the app, read from the source, so a new one can't be missed. */
function doorsInSource(): string[] {
  const named = /(?:openProUpgradeDialog\??\.?\(\s*|\btrigger(?:=|:\s*)|_TRIGGER = )"([a-z_]+)"/g;
  const found = sourceFiles().flatMap((path) =>
    Array.from(readFileSync(path, "utf8").matchAll(named), (match) => match[1]),
  );
  return Array.from(new Set([...found, ...Object.values(STUDIO_TRIGGERS)])).sort();
}
const DOORS = doorsInSource();

test("the reports know every door an offer opens from", () => {
  expect(DOORS).toEqual(expect.arrayContaining(["print_button", "add_more_recipes", CHANGE_RECIPE_TRIGGER, STUDIO_TRIGGERS.cover]));
  expect(DOORS.filter((door) => doorOf(door) === "Other" && !OTHER_DOORS.includes(door))).toEqual([]);
});

describe("a dialog that stops someone's cards has a free way on", () => {
  const LOCKS: ProLockReason[][] = [["theme"], ["card_size"], ["font_size"], ["multi_recipe"], ["theme", "card_size"], ["font_size", "multi_recipe"]];
  const stops = [
    ...["print_button", "download_button"].flatMap((door) => LOCKS.map((locks) => ({ door, locks }))),
    ...DOORS.filter(isAddMoreTrigger).map((door) => ({ door, locks: ["multi_recipe"] as ProLockReason[] })),
  ];
  test.each(stops)("$door, $locks", ({ door, locks }) => {
    const copy = proUpgradeCopy(locks, door, null, null, { revertable: true, soloable: true, swappable: true });
    expect(copy.freeWay).toBeTruthy();
  });
});

describe("the whole price is shown before Continue", () => {
  // The gift and one-book checkouts are pages of their own, not this dialog.
  const sold = DOORS.filter((door) => !["gift_page", "cookbook_unlock"].includes(door) && upgradeOfferFor(door, "free"));
  test.each(sold)("%s", (door) => {
    const offer = upgradeOfferFor(door, "free")!;
    const locks: ProLockReason[] = isAddMoreTrigger(door) ? ["multi_recipe"] : /^(print|download)_button$/.test(door) ? ["card_size"] : [];
    const copy =
      offer.start === "studio" && offer.layout !== "choice"
        ? studioUpgradeCopy(Object.values(STUDIO_TRIGGERS).find((trigger) => trigger === door) ?? STUDIO_TRIGGERS.general)
        : proUpgradeCopy(locks, door, { limit: 10, nextFreeAt: null }, { count: 6, source: "url" }, { revertable: true });
    render(
      <ProUpgradeDialog {...copy} onClose={vi.fn()} onChoose={vi.fn()} busy={false} cookPilotUser={{ uid: "cook-1" } as never} offer={offer} general={isGeneralUpgradeTrigger(door)} trigger={door} />,
    );
    const words = () => document.body.textContent ?? "";
    const periods = Array.from(document.querySelectorAll<HTMLElement>("button, [role=radio]")).filter((control) => /year|month|annual/i.test(control.textContent + (control.getAttribute("aria-label") ?? "")) && !/^Get /.test(control.textContent ?? ""));
    for (const pick of [null, ...periods]) {
      if (pick?.isConnected) fireEvent.click(pick);
      expect(words(), "an amount").toMatch(/\$\d+\.\d\d/);
      expect(words(), "what it's billed by").toMatch(/month|\/mo|year/i);
      expect(words(), "that they can leave").toMatch(/cancel any ?time/i);
      // A yearly plan priced by the month shows what they'd really be charged.
      if (/3\.33|6\.67/.test(words())) expect(words(), "the year's total").toMatch(/\$(39|79)\.99/);
    }
  });
});

/**
 * A price typed into a page keeps the old number when the price changes. Each
 * comes from the product file that decides it, or the sentence built from it
 * in lib/marketingFacts.ts.
 */
test("our prices are typed only in the files that set them", () => {
  const SETS_PRICES = ["lib/proProduct.ts", "lib/studioProduct.ts", "lib/studioAddon.ts", "lib/cookbookProduct.ts", "lib/importPackProduct.ts", "lib/blackFriday.ts"];
  const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const typed = (path: string) => withoutComments(readFileSync(path, "utf8")).match(/\$\d+\.\d\d\b/g) ?? [];
  const ours = new Set(SETS_PRICES.flatMap(typed));
  expect(ours.size).toBeGreaterThan(5);
  // Another company's price in a comparison can be the same number: only ours are looked for.
  const copies = sourceFiles().filter((path) => !SETS_PRICES.includes(path)).flatMap((path) => typed(path).filter((price) => ours.has(price)).map((price) => `${path}: ${price}`));
  expect(copies).toEqual([]);
});
