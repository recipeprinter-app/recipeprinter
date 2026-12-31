import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Metadata } from "next";
import { expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import { SEO_LANDING_PAGE_MAP } from "@/lib/seoLandingPages";

vi.mock("next/font/local", () => ({ default: () => ({ variable: "", className: "" }) }));

/**
 * What every page tells a search engine about itself: which address is its own
 * (canonical), whether to list it, and a title and description nothing else has.
 *
 * Until 2026-12-31 the root layout named the homepage as the canonical address.
 * Next hands a layout's metadata to every page that doesn't set its own, so
 * "page not found", /print, /projects and the account pages all told Google
 * they were the homepage, and a new page that forgot its canonical would have
 * been dropped from search the same way. A page says this through
 * `pageMetadata` (lib/seo.ts); the root layout never says it for them.
 *
 * What to measure, and when: docs/seo-experiments.md, "Measuring search".
 */
type Module = { metadata?: Metadata };
const layouts = import.meta.glob<Module>(["../app/layout.tsx", "../app/*/layout.tsx"]);
const pages = import.meta.glob<Module>(["../app/page.tsx", "../app/*/page.tsx", "../app/updates/*/page.tsx"]);

/** Listed by search engines on purpose, though the sitemap leaves them out. */
const LISTED_OUTSIDE_THE_SITEMAP = ["/redeem"];

const isClient = (file: string) =>
  /^\s*["']use client["']/.test(readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8"));

/** Root layout, then the section's layout, then the page: a later block replaces
    an earlier one whole, as Next does it. */
async function metadataOf(file: string): Promise<Metadata> {
  const section = `../app/${file.split("/")[2]}/layout.tsx`;
  const root = (await layouts["../app/layout.tsx"]()).metadata;
  const layout = layouts[section] ? (await layouts[section]()).metadata : {};
  const page = isClient(file) ? {} : (await pages[file]()).metadata;
  return { ...root, ...layout, ...page };
}

const listed = (metadata: Metadata) =>
  !(typeof metadata.robots === "object" && metadata.robots !== null && metadata.robots.index === false);

it("every page gives search engines one clear answer about itself", async () => {
  const inSitemap = new Set(sitemap().map(({ url }) => new URL(url).pathname));
  const found: Record<string, Metadata> = {};
  for (const file of Object.keys(pages)) {
    if (file.includes("[")) continue;
    found[file.replace("../app", "").replace(/\/page\.tsx$/, "") || "/"] = await metadataOf(file);
  }
  const { generateMetadata } = await import("@/app/[slug]/page");
  for (const slug of SEO_LANDING_PAGE_MAP.keys()) {
    found[`/${slug}`] = await generateMetadata({ params: Promise.resolve({ slug }) });
  }

  const problems: string[] = [];
  const said = new Map<string, string>();
  for (const [path, metadata] of Object.entries(found)) {
    const canonical = metadata.alternates?.canonical;
    if (!listed(metadata)) {
      if (canonical && canonical !== path) problems.push(`${path} is kept out of search but says it is ${canonical}`);
      if (inSitemap.has(path)) problems.push(`${path} is kept out of search but the sitemap submits it`);
      continue;
    }
    if (canonical !== path) problems.push(`${path} says its address is ${canonical ?? "nothing"}`);
    if (!inSitemap.has(path) && !LISTED_OUTSIDE_THE_SITEMAP.includes(path)) {
      problems.push(`${path} can be listed but isn't in the sitemap: add it, or set robots index: false`);
    }
    for (const [what, value] of [["title", metadata.title], ["description", metadata.description]] as const) {
      const text = JSON.stringify(value);
      if (!text) problems.push(`${path} has no ${what}`);
      else if (said.has(what + text)) problems.push(`${path} has the same ${what} as ${said.get(what + text)}`);
      else said.set(what + text, path);
    }
  }
  for (const path of inSitemap) if (!found[path]) problems.push(`${path} is in the sitemap but has no page`);
  expect(problems).toEqual([]);
});

it("a page that doesn't exist claims neither the homepage's address nor a place in search", async () => {
  // Next adds `noindex` to a 404 itself; whatever the root layout says is printed beside it.
  const { metadata } = await layouts["../app/layout.tsx"]();
  expect(metadata?.alternates?.canonical).toBeUndefined();
  expect(JSON.stringify(metadata?.robots ?? {})).not.toMatch(/"(index|follow)":true/);
});
