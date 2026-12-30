import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changesWithin, productOf, reconcile, returnedWithin30Days } from "./analytics-definitions.mjs";

const at = Date.parse("2026-12-30T17:00:00Z");
const sale = (over = {}) => ({ id: "t1", person: "a", product: "pro", at, ...over });
const purchase = (over = {}) => ({ transactionId: undefined, person: "a", product: "pro", gift: false, at: at + 5000, ...over });

describe("matching sales to RevenueCat", () => {
  it("matches by payment id, whoever the browser thought it was", () => {
    const { matched, onlyRevenueCat, onlySite } = reconcile([sale()], [purchase({ transactionId: "t1", person: "b", at: at + 9e7 })]);
    expect(matched.map((m) => m.how)).toEqual(["payment id"]);
    expect([onlyRevenueCat, onlySite]).toEqual([[], []]);
  });

  it("matches older sales by person, product and time", () => {
    expect(reconcile([sale()], [purchase()]).matched).toHaveLength(1);
    expect(reconcile([sale({ product: "gift" })], [purchase({ gift: true })]).matched).toHaveLength(1);
    for (const other of [{ person: "b" }, { product: "studio" }, { gift: true }, { at: at + 2 * 60 * 60 * 1000 }]) {
      const { matched, onlyRevenueCat, onlySite } = reconcile([sale()], [purchase(other)]);
      expect([matched.length, onlyRevenueCat.length, onlySite.length]).toEqual([0, 1, 1]);
    }
  });

  it("counts each record once", () => {
    const { matched, onlyRevenueCat } = reconcile([sale(), sale({ id: "t2", at: at + 1000 })], [purchase()]);
    expect([matched.length, onlyRevenueCat.length]).toEqual([1, 1]);
  });
});

describe("the reports' definitions", () => {
  it.each([
    ["pro_monthly_bf", "pro"], ["studio_annual", "studio"], ["studio_addon_monthly", "studio_addon"],
    ["cookbook_pro_first", "cookbook"], ["import_pack_25", "import_pack"], ["gift_studio_2mo", "gift"], ["new_thing", "other"],
  ])("%s is %s", (id, product) => expect(productOf(id)).toBe(product));

  it("warn when a window crosses a change in what an event means", () => {
    const now = Date.parse("2027-01-10");
    expect(changesWithin(7, now)).toEqual([]);
    expect(changesWithin(35, now).map(([date]) => date)).toContain("2026-12-12");
  });

  it("never count people who haven't had 30 days to come back", () => {
    expect(() => returnedWithin30Days("now()", 30, 0)).toThrow();
    expect(returnedWithin30Days("now()", 60, 30)).toContain("interval 60 day");
  });

  // Each report had its own "not us" filter, and Marketing HQ a wider one.
  it("are imported by every report, never written again", () => {
    const own = readdirSync("scripts")
      .filter((name) => /-report\.mjs$/.test(name))
      .filter((name) => /properties\.internal|is_internal|rc_promo/.test(readFileSync(`scripts/${name}`, "utf8")));
    expect(own).toEqual([]);
  });
});
