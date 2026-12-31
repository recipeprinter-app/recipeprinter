import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PREMIUM_TEMPLATE_ENTITLEMENTS } from "@/lib/premiumTemplates";
import { __resetRateLimitsForTest } from "@/lib/server/rateLimit";

/**
 * Who gets a file from the two routes that make them, asked of the routes themselves with the
 * account's records answered as Firestore answers. The browser's locks are only labels: a request
 * made by hand meets nothing but this. What may never happen is the renderer starting for someone
 * who hasn't paid, or a customer being told "no" because we couldn't look.
 */
const token = vi.hoisted(() => ({ check: null as unknown }));
vi.mock("@/lib/server/cookbookAccess", async (original) => ({
  ...(await original<typeof import("@/lib/server/cookbookAccess")>()),
  checkIdToken: async () => token.check,
}));

import { POST as cards } from "@/app/api/card-export/route";
import { POST as cookbook } from "@/app/api/cookbook-pdf/route";

const RENDERER = "https://renderer.example/render";
type Account = "signed out" | "expired sign-in" | "sign-in unchecked" | "free" | "bought this book" | "bought another book" | "Pro" | "Pro, ended" | "Studio" | "records unreadable";

let rendered = 0;
function be(account: Account) {
  token.check =
    account === "expired sign-in" ? { ok: false, kind: "invalid", reason: "expired" }
      : account === "sign-in unchecked" ? { ok: false, kind: "unavailable", reason: "keys" }
        : { ok: true, uid: "cook" };
  const plan = account.startsWith("Pro") ? "pro" : account === "Studio" ? "studio" : null;
  const ends = new Date(Date.now() + (account === "Pro, ended" ? -1 : 1) * 86_400_000).toISOString();
  const profile = plan
    ? { fields: { recipePrinterEntitlements: { mapValue: { fields: { [plan]: { mapValue: { fields: { active: { booleanValue: true }, expiresAt: { timestampValue: ends } } } } } } } } }
    : { fields: {} };
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
    const url = String(input);
    if (url === RENDERER) {
      rendered += 1;
      return Response.json({ downloadUrl: "https://storage.example/a.pdf", pageCount: 3, fileName: "a.pdf" });
    }
    if (account === "records unreadable") return new Response("{}", { status: 500 });
    if (url.includes("/cookbookUnlocks/")) {
      const theirs = account === "bought this book" ? "book-1" : account === "bought another book" ? "book-2" : null;
      return new Response("{}", { status: theirs && url.endsWith(`/${theirs}`) ? 200 : 404 });
    }
    return Response.json(profile);
  }));
}

beforeEach(() => {
  rendered = 0;
  __resetRateLimitsForTest();
  vi.stubEnv("RECIPEPRINTER_PDF_URL", RENDERER);
  vi.stubEnv("RECIPEPRINTER_PDF_AUTH", "secret");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "key");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo-recipeprinter");
  for (const level of ["log", "warn"] as const) vi.spyOn(console, level).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const recipe = (id: string) => ({ id, recipe: { title: id, ingredients: [], instructions: [] } });
const [premium] = Object.keys(PREMIUM_TEMPLATE_ENTITLEMENTS);
const deck = (settings: Record<string, unknown>, count = 1) => ({
  output: "pdf",
  // Claims a request can make about itself, all ignored.
  brandHidden: true, entitlements: ["pro", "studio"], uid: "someone-who-paid",
  project: { id: "book-1", settings, sections: [{ id: "s", items: Array.from({ length: count }, (_, i) => recipe(`r${i}`)) }] },
});

async function ask(route: (request: Request) => Promise<Response>, account: Account, body: unknown) {
  be(account);
  const answer = await route(new Request("http://localhost/api/export", {
    method: "POST",
    headers: { "content-type": "application/json", ...(account === "signed out" ? {} : { authorization: "Bearer token" }) },
    body: JSON.stringify(body),
  }));
  return { status: answer.status, rendered };
}

const refused = (status: number) => ({ status, rendered: 0 });
const made = { status: 200, rendered: 1 };

test.each<[Account, object]>([
  ["signed out", refused(401)],
  ["expired sign-in", refused(401)],
  ["sign-in unchecked", refused(503)],
  ["free", refused(403)],
  ["bought another book", refused(403)],
  ["Pro", refused(403)],
  ["records unreadable", refused(503)],
  ["bought this book", made],
  ["Studio", made],
])("a cookbook's PDF, %s", async (account, answer) => {
  expect(await ask(cookbook, account, deck({}))).toEqual(answer);
});

test.each<[Account, object]>([
  ["signed out", refused(403)],
  ["expired sign-in", refused(403)],
  ["sign-in unchecked", refused(503)],
  ["free", refused(403)],
  ["bought this book", refused(403)],
  ["Pro, ended", refused(403)],
  ["records unreadable", refused(503)],
  ["Pro", made],
  ["Studio", made],
])("cards that need Pro, %s", async (account, answer) => {
  for (const paid of [deck({ template: premium }), deck({ cardSize: "card-6x4" }), deck({}, 2)]) {
    rendered = 0;
    expect(await ask(cards, account, paid)).toEqual(answer);
  }
});

test("one free card downloads for everyone, even when we can't look them up", async () => {
  for (const account of ["signed out", "free", "Pro", "expired sign-in", "records unreadable"] as const) {
    rendered = 0;
    expect(await ask(cards, account, deck({})), account).toEqual(made);
  }
});
