// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFINITION_CHANGES } from "../scripts/analytics-definitions.mjs";

/**
 * The rules in docs/analytics.md that a new event or a changed setting could
 * break without anyone noticing. When one fails, the fix is the change it
 * names, not this file: a setting or a free-text field is a decision about
 * what we record of our customers.
 */

const ANALYTICS = join("lib", "analytics.ts");

/** Every event, its properties, and which of those can hold any text at all.
 *  Asked of the compiler, so a shared type can't hide one. */
function declaredEvents() {
  const { config } = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ".");
  const program = ts.createProgram([ANALYTICS], { ...options, noEmit: true, types: [] });
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(ANALYTICS)!;
  const declaration = file.statements.find(
    (node): node is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(node) && node.name.text === "EventProps",
  )!;
  const anyText = (type: ts.Type): boolean =>
    type.isUnion()
      ? type.types.some(anyText)
      : Boolean(type.flags & (ts.TypeFlags.String | ts.TypeFlags.Any | ts.TypeFlags.Unknown)) ||
        (checker.isArrayType(type) && checker.getTypeArguments(type as ts.TypeReference).some(anyText));
  return checker
    .getTypeAtLocation(declaration.name)
    .getProperties()
    .map((event) => {
      const type = checker.getTypeOfSymbol(event);
      const properties = (type.isUnion() ? type.types : [type]).flatMap((shape) => shape.getProperties());
      return {
        name: event.name,
        described: Boolean(ts.getLeadingCommentRanges(file.text, event.valueDeclaration!.pos)?.length),
        properties: [...new Set(properties.map((property) => property.name))],
        text: [...new Set(properties.filter((property) => anyText(checker.getTypeOfSymbolAtLocation(property, declaration))).map((property) => property.name))],
      };
    });
}

/**
 * Properties that can hold any text, and what each holds. The type can't stop
 * a name or an email going into one, so a new one is reviewed here: prefer a
 * fixed list of values, never send what identifies a person, and check that
 * the privacy page covers it.
 */
const TEXT_FIELDS: Record<string, string> = {
  // Ids that join events. None is a person's name or address.
  attempt: "id of one try at choosing a file",
  cookbookId: "id of a book",
  customerId: "RevenueCat customer id: the account id, or a random one",
  importId: "id of an import",
  recoveredFrom: "importId of the failed import this one follows",
  transactionId: "id of a payment",
  // Our own ids, never the link's token (lib/collectionPrivacy).
  collectionId: "id of a recipe collection",
  referredByCollectionId: "id of the collection whose link they arrived by",
  // Which recipe and which site, to find and fix a bad import.
  url: "address of the recipe page being imported",
  hostname: "the recipe's website",
  host: "the photo's website",
  language: "language of the recipe",
  debugPath: "where our copy of a failed import is kept",
  parserVersion: "version of the recipe reader",
  // Our own words for what happened, or an error's code or trimmed message.
  category: "kind of failure",
  code: "error code",
  error: "error message",
  errorCode: "error code",
  errorDetail: "what the recipe reader said went wrong",
  errorName: "type of error",
  loadsDuringWait: "what the page was still loading as it printed",
  reason: "why it failed",
  reasons: "why photos were left out",
  // Our own names for places, prompts and offers.
  control: "class of a button",
  design: "version of the upgrade dialog",
  discount_code: "code used at checkout",
  page: "path on this site",
  path: "path on this site",
  price: "price shown",
  printer: "print shop chosen",
  question: "our FAQ question",
  source: "place on the site",
  to: "path on this site",
  trigger: "upgrade prompt",
  // About a file the cook chose. The name is theirs: kept to help one cook at
  // a time with an export that wouldn't open.
  name: "name of a Paprika export",
  extension: "file extension",
  magic: "first bytes of the file",
  mimeType: "file type",
  // The one place a cook's own words are sent: the answer they type when we
  // ask why they didn't upgrade, or are cancelling.
  detail: "typed answer to our question",
};

/** A failure that needs no reason, and why. */
const ONE_CAUSE = new Set(["working_draft_backup_failed" /* storage is full or off */]);

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

describe("every event", () => {
  const events = declaredEvents();

  it("says when it fires", () => {
    expect(events.length).toBeGreaterThan(100);
    expect(events.filter((event) => !event.described).map((event) => event.name)).toEqual([]);
  });

  it("sends free text only in the fields reviewed here", () => {
    expect([...new Set(events.flatMap((event) => event.text))].sort()).toEqual(Object.keys(TEXT_FIELDS).sort());
    // `detail` is a cook's own words, for this question only.
    expect(events.filter((event) => event.text.includes("detail")).map((event) => event.name)).toEqual(["pro_cancel_reason_answered"]);
  });

  it("that reports a failure says why", () => {
    const why = ["reason", "code", "errorCode", "stage", "error"];
    const silent = events.filter(
      (event) => event.name.endsWith("_failed") && !ONE_CAUSE.has(event.name) && !why.some((field) => event.properties.includes(field)),
    );
    expect(silent.map((event) => event.name)).toEqual([]);
  });
}, 60_000);

it("only lib/analytics.ts talks to PostHog", () => {
  const others = ["app", "components", "lib"]
    .flatMap(sources)
    .filter((path) => path !== ANALYTICS && /from ["']posthog|import\(["']posthog|\bposthog\.\w+\(/.test(readFileSync(path, "utf8")));
  // The privacy rules name PostHog's own types; analytics.ts is what uses them.
  expect(others).toEqual(["lib/collectionPrivacy.ts"]);
  expect(readFileSync(others[0]!, "utf8").match(/.*["']posthog.*/g)).toEqual([expect.stringMatching(/^import type /)]);
});

it("a change in what an event means has the same dates in the reports and the docs", () => {
  const docs = readFileSync(join("docs", "analytics.md"), "utf8");
  for (const [date] of DEFINITION_CHANGES) expect(docs).toContain(`| ${date} |`);
});

describe("what PostHog is set to record", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/appEnvironment");
  });

  // Amelia, 2026-12-30: automatic click tracking stays off, and recordings
  // keep showing what customers see. Changing either needs her, and the
  // privacy page describes both.
  it("is the events we chose and recordings of the page, with form fields masked", async () => {
    vi.doMock("@/lib/appEnvironment", () => ({ isProductionRuntime: () => true }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } })));
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    vi.useFakeTimers();
    const { initAnalytics } = await import("./analytics");
    initAnalytics();
    await vi.runAllTimersAsync();
    vi.useRealTimers();
    const { default: posthog } = await import("posthog-js");
    await vi.waitFor(() => expect(posthog.__loaded).toBe(true));

    const { autocapture, capture_heatmaps, capture_dead_clicks, disable_session_recording, session_recording } = posthog.config;
    expect({ autocapture, capture_heatmaps, capture_dead_clicks }).toEqual({
      autocapture: false,
      capture_heatmaps: false,
      capture_dead_clicks: false,
    });
    expect(disable_session_recording).toBe(false);
    // Anything more (hidden text, blocked parts) would hide what a customer saw.
    // Only what a contributor said about themselves is (Amelia, 2026-12-31;
    // collectionRecording.test.tsx), and a collection's private link.
    expect(session_recording).toEqual({
      maskAllInputs: true,
      maskTextSelector: "[data-contributed]",
      blockSelector: "[data-contributed-photo]",
      maskAttributeFn: expect.any(Function),
      maskCapturedNetworkRequestFn: expect.any(Function),
    });
    const attribute = session_recording!.maskAttributeFn!;
    expect(attribute("title", "Beef stew", document.createElement("p"))).toBe("Beef stew");
  });
});
