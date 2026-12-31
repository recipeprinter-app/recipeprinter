import dns from "node:dns";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// An attacker's DNS: a public address when the route asks, loopback a moment later when the
// connection is made. The connection's resolver is patched in place, because Node's own fetch reads
// it from there. Nothing here leaves the machine.
vi.mock("node:dns/promises", () => ({ lookup: async () => [{ address: "93.184.216.34", family: 4 }] }));
const realLookup = dns.lookup;
const loopback = (_host: string, options: { all?: boolean }, done: (...args: unknown[]) => void) =>
  options?.all ? done(null, [{ address: "127.0.0.1", family: 4 }]) : done(null, "127.0.0.1", 4);

vi.mock("@/lib/server/cookbookAccess", async (original) => ({
  ...(await original<typeof import("@/lib/server/cookbookAccess")>()),
  checkIdToken: async () => ({ ok: true, uid: "cook" }),
}));

import { POST as pdfLink } from "@/app/api/pdf-link/route";
import { POST as websitePhoto } from "@/app/api/website-photo/route";
import { POST as parse } from "@/app/api/parse/route";
import { fetchPublicUrl } from "@/lib/server/publicFetch";
import { requestDeadline } from "@/lib/server/requestDeadline";
import { __resetRateLimitsForTest } from "@/lib/server/rateLimit";

let internal: http.Server;
let port = 0;
let reached: string[] = [];

beforeAll(async () => {
  internal = http.createServer((request, response) => {
    reached.push(request.url ?? "");
    response.setHeader("content-type", "text/html");
    response.end("%PDF-1.4 <html>internal</html>");
  });
  await new Promise<void>((ready) => internal.listen(0, "127.0.0.1", ready));
  port = (internal.address() as AddressInfo).port;
});
afterAll(() => new Promise((closed) => internal.close(closed)));
beforeEach(() => {
  dns.lookup = loopback as unknown as typeof dns.lookup;
  reached = [];
  __resetRateLimitsForTest();
});
afterEach(() => {
  dns.lookup = realLookup;
});

describe("an address that changes between the check and the connection", () => {
  it.each([
    ["/api/parse", parse],
    ["/api/pdf-link", pdfLink],
    ["/api/website-photo", websitePhoto],
  ])("%s never connects to it", async (path, route) => {
    const response = await route(
      new Request(`http://localhost${path}`, {
        method: "POST",
        headers: { authorization: "Bearer token", "x-forwarded-for": "203.0.113.70" },
        body: JSON.stringify({ url: `http://rebind.attacker-site.com:${port}/file.pdf` }),
      }),
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(reached).toEqual([]);
  });

  it("says the address isn't public, as it does when the first check catches it", async () => {
    const outcome = await fetchPublicUrl(new URL(`http://rebind.attacker-site.com:${port}/`), {
      headers: {},
      maxRedirects: 0,
      hopTimeoutMs: 2_000,
      deadline: requestDeadline(5_000),
    });
    expect(outcome).toEqual({ kind: "refused", problem: "private" });
  });
});

// A new route that fetches a customer's or a page's address with plain `fetch` has none of this.
describe("server code fetches an address somebody else chose only through publicFetch", () => {
  /** Files that call `fetch` themselves, because the address is ours or a fixed service's. */
  const FIXED_ADDRESSES: Record<string, string> = {
    "app/api/card-export/route.ts": "our renderer (RECIPEPRINTER_PDF_URL)",
    "app/api/cookbook-pdf/route.ts": "our renderer (RECIPEPRINTER_PDF_URL)",
    "app/api/parse/route.ts": "CookPilot's parser (COOKPILOT_*_PARSER_URL)",
    "app/api/pro/manage/route.ts": "RevenueCat",
    "lib/server/cookbookAccess.ts": "Firestore",
    "lib/server/facebookShareLink.ts": "facebook.com only, checked on every hop",
    "lib/server/firebaseIdToken.ts": "Google's certificates",
    "lib/server/indexNow.ts": "IndexNow",
    "lib/server/printPass.ts": "Firestore",
    "lib/server/renderExport.ts": "our renderer (RECIPEPRINTER_PDF_URL)",
  };
  const root = resolve(__dirname, "../..");
  const files = ["app", "lib/server"].flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
      .map((name) => relative(root, join(root, folder, name)))
      .filter((name) => /(^|\/)(route|[^/]+)\.ts$/.test(name) && !/\.test\.ts$/.test(name))
      .filter((name) => name.startsWith("lib/server/") || name.endsWith("/route.ts")),
  );
  const fetches = (source: string) => /(?<![\w.])fetch\(|https?\.(get|request)\(|from "undici"/.test(source);

  it("and every other caller is listed here with where it goes", () => {
    expect(files.length).toBeGreaterThan(20);
    const callers = files
      .filter((name) => name !== "lib/server/publicFetch.ts")
      .filter((name) => fetches(readFileSync(join(root, name), "utf8")));
    expect(callers.sort()).toEqual(Object.keys(FIXED_ADDRESSES).sort());
  });
});
