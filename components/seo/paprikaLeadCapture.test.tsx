// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { QueueItem } from "@/types/recipe";
import { paprikaLeads, startPaprikaLead } from "@/lib/paprikaLead";

interface Importer {
  onAddUrl: (url: string) => void;
  onAddReadyRecipes: (recipes: QueueItem[]) => unknown;
}
const mocks = vi.hoisted(() => ({ importer: null as unknown, push: vi.fn() }));
vi.mock("@/components/ImportPanel", () => ({
  ImportPanel: (props: unknown) => {
    mocks.importer = props;
    return null;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, prefetch: vi.fn() }) }));
vi.mock("@/lib/pendingImport", () => ({ stashPendingImport: async () => true }));
vi.mock("@/lib/importMeter", async (original) => ({
  ...(await original<typeof import("@/lib/importMeter")>()),
  refuseImportIfSpent: async () => false,
}));

import { SeoCapture } from "@/components/seo/SeoCapture";

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});
afterEach(cleanup);

const exported = (importer: Importer) => importer.onAddReadyRecipes([{ id: "soup", method: "paprika" } as QueueItem]);
const link = (importer: Importer) => importer.onAddUrl("https://example.com/soup");

// Add recipes on /print opens on Paprika (lib/paprikaLead) for whoever brought
// an export in on the Paprika page, and stops once any page brings something else.
it.each([
  { page: "the Paprika page", brings: "an export", add: exported, primarySource: "paprika" as const, before: false, after: true },
  { page: "the Paprika page", brings: "a link", add: link, primarySource: "paprika" as const, before: true, after: false },
  { page: "another page", brings: "an export", add: exported, primarySource: undefined, before: false, after: false },
  { page: "another page", brings: "a link", add: link, primarySource: undefined, before: true, after: false },
])("$brings on $page: Paprika leads goes from $before to $after", async ({ add, primarySource, before, after }) => {
  if (before) startPaprikaLead();
  render(<SeoCapture primarySource={primarySource} />);
  await act(async () => void add(mocks.importer as Importer));
  expect(mocks.push).toHaveBeenCalled();
  expect(paprikaLeads()).toBe(after);
});
