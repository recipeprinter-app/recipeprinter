import { expect, it } from "vitest";
import nextConfig from "@/next.config.mjs";

/**
 * Who may show the site in a frame. Tried against the live header in Chromium,
 * WebKit and Firefox on 2026-12-31: PostHog and our own pages could, others
 * and a look-alike host couldn't.
 */
it("only our own pages and PostHog's heatmaps may frame the site, on every page", async () => {
  const everyPage = (await nextConfig.headers!()).filter(({ source }) => source === "/:path*").flatMap(({ headers }) => headers);
  const policies = everyPage.filter(({ key }) => key === "Content-Security-Policy").map(({ value }) => value);
  expect(policies).toHaveLength(1);
  const [, sources] = /(?:^|;)\s*frame-ancestors ([^;]+)/.exec(policies[0]!) ?? [];
  expect(sources?.trim().split(/\s+/).sort()).toEqual(["'self'", "https://*.posthog.com"]);
  // It has no way to name two sites: any value would shut PostHog out in some browser.
  expect(everyPage.map(({ key }) => key.toLowerCase())).not.toContain("x-frame-options");
});
