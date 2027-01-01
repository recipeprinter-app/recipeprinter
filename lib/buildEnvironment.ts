import type { AppEnvironment } from "@/lib/environmentGuard.mjs";

/**
 * Which environment this build belongs to: development (local, CI), staging (every Vercel
 * preview, staging.recipeprinter.com) or production. Baked in by next.config.mjs from
 * VERCEL_ENV, so it is the same on the server and in the browser. Unlike `isProductionRuntime`,
 * which asks where the page is being looked at, this asks which backend the build was made for.
 * See lib/environmentGuard.mjs.
 */
export function appEnvironment(): AppEnvironment {
  const value = process.env.NEXT_PUBLIC_APP_ENV;
  return value === "production" || value === "staging" ? value : "development";
}
