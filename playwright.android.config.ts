import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/** Real Android Chrome on an emulator (e2e/android, .github/workflows/android.yml).
    Run with `npm run test:android` while one device or emulator is connected. */
export default defineConfig({
  ...base,
  testDir: "e2e/android",
  testMatch: /\.android\.ts$/,
  // One phone.
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // A second try takes minutes on a phone, and hides a press that only sometimes lands.
  retries: 0,
  projects: [{ name: "android" }],
});
