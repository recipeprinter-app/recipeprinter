import { describe, expect, it } from "vitest";
import { MOST_PROJECTS, OWNERS_RECORDED_AT, latestProjects } from "@/lib/savedWork";
import type { PrintProjectSummary } from "@/types/recipe";

/* The home page names projects out loud, on a computer other people may use.
   These hold whose they may be and which come first
   (docs/product-principles.md, 6; docs/keeping-work-safe.md, 10). */

const DAY = 86_400_000;
const at = (days: number) => OWNERS_RECORDED_AT + days * DAY;
type Entry = PrintProjectSummary & { heldByAccount?: boolean };
const entry = (id: string, days: number, more: Partial<Entry> = {}): Entry =>
  ({ id, kind: "cookbook", title: id, recipeCount: 3, coverThumbs: [], sections: [], ownerUid: "", updatedAt: at(days), ...more }) as Entry;
const owned = (uid: string) => (project: PrintProjectSummary) => project.ownerUid || (project.id.startsWith("owed") ? uid : null);
const pick = (input: { uid: string | null; shelf?: Entry[]; account?: PrintProjectSummary[] }) =>
  latestProjects({ shelf: [], account: [], ownerOf: owned("ana"), ...input }).cookbooks[0]?.id ?? null;

describe("signed out", () => {
  it.each<[string, Entry[], string | null]>([
    ["nothing in this browser", [], null],
    ["the latest of what was begun signed out", [entry("old", 1), entry("new", 3), entry("mid", 2)], "new"],
    ["a printing project, however new", [entry("book", 1), entry("soup", 4, { kind: "printProject" })], "book"],
    ["only printing projects", [entry("soup", 4, { kind: "printProject" })], null],
    ["a cookbook with nothing in it yet", [entry("book", 1), entry("empty", 4, { recipeCount: 0 })], "book"],
    ["never an account's work, however new", [entry("mine", 1), entry("anas", 5, { ownerUid: "ana" })], "mine"],
    ["only an account's work", [entry("anas", 5, { ownerUid: "ana" })], null],
    ["work promised to an account", [entry("owed", 5)], null],
    // From before copies said whose they were: it could be anyone's.
    ["a copy too old to say whose it is", [entry("before", -1)], null],
    ["a copy with no date", [entry("undated", 1, { updatedAt: undefined })], null],
    // An account's revision on it, so it came out of an account.
    ["a copy that came from an account", [entry("from-account", 2, { revision: 4 })], null],
    ["a copy an account holds", [entry("held", 2, { heldByAccount: true })], null],
  ])("%s", (_case, shelf, expected) => {
    expect(pick({ uid: null, shelf })).toBe(expected);
  });
});

describe("signed in", () => {
  it.each<[string, Entry[], PrintProjectSummary[], string | null]>([
    ["nothing anywhere", [], [], null],
    ["a printing project, however new", [], [entry("book", 1), entry("soup", 4, { kind: "printProject" })], "book"],
    ["the account's latest, in any order", [], [entry("a", 1), entry("b", 4), entry("c", 2)], "b"],
    ["work begun signed out, when it is newer", [entry("fresh", 6)], [entry("b", 4)], "fresh"],
    ["the account's, when it is newer", [entry("stale", 2)], [entry("b", 4)], "b"],
    ["their own first save that never landed", [entry("owed", 6)], [entry("b", 4)], "owed"],
    ["never somebody else's", [entry("bens", 9, { ownerUid: "ben" })], [entry("b", 4)], "b"],
    // Its account copy is gone: they deleted it, here or on another device.
    ["never a project they deleted", [entry("deleted", 9, { ownerUid: "ana", heldByAccount: true })], [entry("b", 4)], "b"],
    ["never a deleted one with a revision", [entry("deleted", 9, { ownerUid: "ana", revision: 3 })], [entry("b", 4)], "b"],
  ])("%s", (_case, shelf, account, expected) => {
    expect(pick({ uid: "ana", shelf, account })).toBe(expected);
  });

  it("lists the latest few, newest first, from both places, each once and only the cook's own", () => {
    const shelf = [entry("fresh", 9), entry("b", 8, { ownerUid: "ana" }), entry("bens", 9, { ownerUid: "ben" })];
    const account = [entry("a", 1), entry("b", 4), entry("c", 2), entry("soup", 7, { kind: "printProject" }), entry("d", 3), entry("e", 5), entry("f", 6), entry("g", 7)];
    const ids = latestProjects({ uid: "ana", shelf, account, ownerOf: owned("ana") }).cookbooks.map(({ id }) => id);
    expect(ids).toEqual(["fresh", "g", "f", "e", "b", "d"]);
    expect(ids).toHaveLength(MOST_PROJECTS);
    expect(latestProjects({ uid: "ana", shelf, account, ownerOf: owned("ana") }).cards.map(({ id }) => id)).toEqual(["soup"]);
  });

  it("describes a project held in both places as the account does, unless this browser has newer edits", () => {
    const account = [entry("b", 4, { ownerUid: "ana", revision: 7, title: "Account" })];
    const local = (revision?: number) => [entry("b", 5, { ownerUid: "ana", revision, title: "Here" })];
    const title = (revision?: number) =>
      latestProjects({ uid: "ana", shelf: local(revision), account, ownerOf: owned("ana") }).cookbooks[0]?.title;
    expect(title()).toBe("Account");
    expect(title(6)).toBe("Account");
    expect(title(7)).toBe("Here");
  });
});

it("holds recipe cards to the same rule about whose they are", () => {
  const cards = (id: string, more: Partial<Entry> = {}) => entry(id, 2, { kind: "printProject", ...more });
  const shelf = [cards("mine"), cards("anas", { ownerUid: "ana" }), cards("held", { heldByAccount: true }), entry("before", -1, { kind: "printProject" })];
  const ids = (uid: string | null) =>
    latestProjects({ uid, shelf, account: [], ownerOf: owned("ana") }).cards.map(({ id }) => id);
  expect(ids(null)).toEqual(["mine"]);
  expect(ids("ben")).toEqual(["mine"]);
});
