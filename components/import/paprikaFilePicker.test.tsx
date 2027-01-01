// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/components/CookPilotAuth", () => ({ useCookPilotAuth: () => ({ user: null, ready: true }) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

import { RecipeAppsPanel } from "@/components/import/RecipeAppsPanel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

// Without Paprika installed, iOS greys out a .paprikarecipes file unless the
// input also takes any file (iPadOS 17.5 and 26.5, 2027-01-01). Elsewhere the
// file window keeps to exports.
it.each([
  ["an iPad, which says it's a Mac", MAC, "MacIntel", 5, true],
  ["an iPhone", IPHONE, "iPhone", 5, true],
  ["a Mac", MAC, "MacIntel", 0, false],
  ["Android", ANDROID, "Linux armv8l", 5, false],
])("lets %s pick a Paprika export", async (_, userAgent, platform, maxTouchPoints, anyFile) => {
  vi.stubGlobal("navigator", { userAgent, platform, maxTouchPoints, language: "en-US", onLine: true });
  const { container } = render(
    <RecipeAppsPanel items={[]} onAddRecipes={() => 0} commitLabel="Add" primarySource="paprika" />,
  );
  const accepts = () => container.querySelector<HTMLInputElement>('input[type="file"]')!.accept.split(",");
  await waitFor(() => expect(accepts().includes("application/octet-stream")).toBe(anyFile));
  expect(accepts()).toEqual(expect.arrayContaining([".paprikarecipes", ".paprikarecipe", ".zip"]));
});
