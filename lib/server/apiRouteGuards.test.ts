import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { __resetRateLimitsForTest } from "@/lib/server/rateLimit";

/**
 * What stands in front of every API route, and proof that it does.
 *
 * A route is open to the whole internet the day it ships. One that isn't in this table fails the
 * first test, so a new route has to say who may call it. Each thing it says is then tried.
 */
interface Guards {
  /**
   * Refuses a browser on another website. Needed wherever a call costs us something and no account
   * is asked for: each visitor of that website brings their own IP, so the per-IP limit never binds.
   */
  otherSites: "refused" | `allowed: ${string}`;
  /** Needs a signed-in account, proved by a token Google signed. */
  account: "required" | `not asked: ${string}`;
  /** Calls one address may make before it's told to wait. */
  limit: number | "per account" | `none: ${string}`;
  body?: unknown;
}

const PREFLIGHT = "allowed: it needs an Authorization header, which another site's page can't send";

const ROUTES: Record<string, Guards> = {
  "POST card-export": {
    otherSites: "refused",
    account: "not asked: printing a card is free",
    limit: 12,
    body: { output: "pdf" },
  },
  "POST cookbook-pdf": { otherSites: PREFLIGHT, account: "required", limit: 10, body: { project: { id: "book" } } },
  "GET cookbook-pdf": { otherSites: PREFLIGHT, account: "required", limit: 300 },
  "POST gift-card": {
    otherSites: "refused",
    account: "not asked: the gift's code is what the giver holds",
    limit: 12,
    body: { output: "pdf" },
  },
  "POST indexnow": {
    otherSites: "allowed: only our deploy workflow holds its secret",
    account: "not asked: a secret instead",
    limit: "none: a secret instead",
  },
  "GET meter-address": {
    otherSites: "allowed: it tells a caller their own address, and costs nothing",
    account: "not asked: signed-out cooks import too",
    limit: "none: it calls nothing",
  },
  "POST parse": {
    otherSites: "refused",
    account: "not asked: signed-out cooks import too",
    limit: 30,
    body: { url: "not a link" },
  },
  "POST pdf-link": {
    otherSites: "refused",
    account: "not asked: signed-out cooks import too",
    limit: 20,
    body: { url: "" },
  },
  "POST print-pass": { otherSites: PREFLIGHT, account: "required", limit: 30, body: { action: "issue" } },
  "POST pro/manage": { otherSites: "refused", account: "required", limit: "per account" },
  "POST website-photo": { otherSites: "refused", account: "required", limit: "per account", body: { url: "x" } },
};

const API = resolve(__dirname, "../../app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (request: Request) => Promise<Response> | Response;

const upstream = vi.fn();

beforeEach(() => {
  __resetRateLimitsForTest();
  upstream.mockReset();
  // Google's signing keys: none, so a token nobody signed is judged on its own.
  upstream.mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const [name, value] of Object.entries({
    COOKPILOT_RECIPE_PARSER_URL: "https://parser.invalid/parse",
    RECIPEPRINTER_PARSER_SECRET: "test-secret",
    RECIPEPRINTER_PDF_URL: "https://renderer.invalid/",
    RECIPEPRINTER_PDF_AUTH: "test-secret",
    REVENUECAT_SECRET_KEY: "test-secret",
    REVENUECAT_PROJECT_ID: "test",
    NEXT_PUBLIC_FIREBASE_API_KEY: "test",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test",
    INDEXNOW_SUBMIT_SECRET: "test-secret",
    VERCEL_ENV: "production",
  }))
    vi.stubEnv(name, value);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const routeModule = async (path: string) =>
  (await import(/* @vite-ignore */ resolve(API, path, "route.ts"))) as Record<string, Handler>;

async function handlerFor(route: string): Promise<Handler> {
  const [method, path] = route.split(" ");
  return (await routeModule(path))[method];
}

function call(route: string, headers: Record<string, string>, body: unknown = ROUTES[route].body ?? {}) {
  const [method, path] = route.split(" ");
  const id = "00000000-0000-4000-8000-000000000000";
  return new Request(`http://localhost/api/${path}${method === "GET" ? `?exportId=${id}` : ""}`, {
    method,
    headers: { "x-forwarded-for": "203.0.113.60", ...headers },
    ...(method === "GET" ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });
}

/** Calls that reached anything of ours or a paid service, rather than Google's public keys. */
const spent = () => upstream.mock.calls.filter(([url]) => !String(url).startsWith("https://www.googleapis.com/robot/"));

const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const soon = Math.floor(Date.now() / 1000) + 3600;
const claims = { sub: "someone-else", aud: "test", iss: "https://securetoken.google.com/test", iat: soon - 3600, exp: soon };
const FORGED = {
  "no signature": `${base64({ alg: "none" })}.${base64(claims)}.`,
  "a signature nobody's key made": `${base64({ alg: "RS256", kid: "made-up" })}.${base64(claims)}.c2lnbmF0dXJl`,
  "not a token": "hello",
};

const where = (wanted: (guards: Guards) => boolean) => Object.keys(ROUTES).filter((route) => wanted(ROUTES[route]));

describe("every API route says who may call it", () => {
  it("and none is missing from the table", async () => {
    const found: string[] = [];
    for (const file of readdirSync(API, { recursive: true, encoding: "utf8" })) {
      if (!file.endsWith("route.ts")) continue;
      const path = file.replace(/\/route\.ts$/, "");
      const route = await routeModule(path);
      found.push(...METHODS.filter((method) => method in route).map((method) => `${method} ${path}`));
    }
    expect(found.sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it.each(where((guards) => guards.otherSites === "refused"))("%s refuses another website", async (route) => {
    const handler = await handlerFor(route);
    for (const origin of ["https://evil.example", "null", "http://localhost.evil.example"]) {
      // text/plain is what a cross-site form or no-preflight fetch can send.
      const response = await handler(call(route, { origin, "content-type": "text/plain" }));
      expect(response.status, origin).toBe(403);
    }
    expect(upstream).not.toHaveBeenCalled();
    for (const headers of [{ origin: "http://localhost" }, {}]) {
      expect((await handler(call(route, headers as Record<string, string>))).status).not.toBe(403);
    }
  });

  it.each(where((guards) => guards.account === "required"))("%s needs a real sign-in", async (route) => {
    const handler = await handlerFor(route);
    expect((await handler(call(route, {}))).status, "no token").toBe(401);
    for (const [what, token] of Object.entries(FORGED)) {
      expect((await handler(call(route, { authorization: `Bearer ${token}` }))).status, what).toBe(401);
    }
    expect(spent()).toEqual([]);
  });

  it.each(where((guards) => typeof guards.limit === "number"))("%s stops one address calling it forever", async (route) => {
    const handler = await handlerFor(route);
    const limit = ROUTES[route].limit as number;
    const statuses = [];
    for (let n = 0; n <= limit; n += 1) statuses.push((await handler(call(route, {}))).status);
    expect(statuses.slice(0, limit)).not.toContain(429);
    expect(statuses[limit]).toBe(429);
  });

  it.each(where((guards) => guards.body !== undefined))("%s answers a body it can't read", async (route) => {
    const handler = await handlerFor(route);
    for (const body of ["", "{", "null", "[]", '"text"', "7"]) {
      const status = (await handler(call(route, {}, body))).status;
      expect(status, body).toBeGreaterThanOrEqual(400);
      expect(status, body).toBeLessThan(500);
    }
    expect(spent()).toEqual([]);
  });

  it("POST indexnow refuses a caller without its secret", async () => {
    const handler = await handlerFor("POST indexnow");
    for (const headers of [{}, { authorization: "Bearer nope" }, { authorization: "test-secret" }]) {
      expect((await handler(call("POST indexnow", headers as Record<string, string>))).status).toBe(401);
    }
    vi.stubEnv("INDEXNOW_SUBMIT_SECRET", "");
    expect((await handler(call("POST indexnow", { authorization: "Bearer " }))).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });
});
