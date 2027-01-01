// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { rememberCookPilotSignedIn } from "@/lib/cookPilotSession";
import { holdSavedTiles, rememberSavedTiles, savedTilesInlineScript } from "@/lib/savedWorkPlace";
import { SAVED_TILES_KEY } from "@/lib/storage";

const outlines = () => Number(document.documentElement.getAttribute("data-saved-tiles") ?? 0);
const firstPaint = () => {
  document.documentElement.removeAttribute("data-saved-tiles");
  new Function(savedTilesInlineScript())();
  return outlines();
};
const shown = (tab: "cards" | "cookbook") => (holdSavedTiles(tab), outlines());

beforeEach(() => {
  rememberCookPilotSignedIn(false);
  localStorage.clear();
});

it("holds room for what each tab showed last time, and the first paint agrees", () => {
  expect([firstPaint(), shown("cards"), shown("cookbook")]).toEqual([0, 0, 0]);
  rememberCookPilotSignedIn(true);
  expect([firstPaint(), shown("cards")]).toEqual([4, 4]);
  rememberSavedTiles("cookbook", 2);
  rememberSavedTiles("cards", 3);
  expect([firstPaint(), shown("cards"), shown("cookbook")]).toEqual([3, 3, 2]);
  rememberSavedTiles("cards", 0);
  expect([firstPaint(), shown("cards"), shown("cookbook")]).toEqual([0, 0, 2]);
  localStorage.setItem(SAVED_TILES_KEY, "nonsense");
  expect([firstPaint(), shown("cards"), shown("cookbook")]).toEqual([0, 0, 0]);
});

it("forgets it at sign-out, not when a signed-out visit is confirmed", () => {
  rememberSavedTiles("cards", 2);
  rememberCookPilotSignedIn(false);
  expect(firstPaint()).toBe(2);
  rememberCookPilotSignedIn(true);
  rememberCookPilotSignedIn(false);
  expect([firstPaint(), localStorage.getItem(SAVED_TILES_KEY)]).toEqual([0, null]);
});
