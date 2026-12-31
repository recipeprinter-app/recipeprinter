#!/usr/bin/env node
/**
 * What is in a page's first-load JavaScript, by source file, in gzipped kB.
 *
 *   BUNDLE_SOURCES=1 NEXT_DIST_DIR=.next-size npx next build
 *   NEXT_DIST_DIR=.next-size node scripts/bundle-sources.mjs [/print/page] [--top 60] [--json <file>]
 *
 * Each script's minified characters are given to the file its source map names, and the script's
 * gzipped size is shared out in that proportion. So a file's number is an estimate (code that
 * repeats compresses better than its share), but the total is exact and matches the budget check.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { TraceMap, eachMapping } from "@jridgewell/trace-mapping";

const args = process.argv.slice(2);
const option = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const route = args[0]?.startsWith("/") ? args[0] : "/print/page";
const dir = process.env.NEXT_DIST_DIR || ".next";

const { pages } = JSON.parse(readFileSync(join(dir, "app-build-manifest.json"), "utf8"));
const scripts = [...new Set([...(pages[route] ?? []), ...pages["/layout"]])].filter((file) => file.endsWith(".js"));

/** `webpack://_N_E/./lib/x.ts?abcd` and `../../node_modules/y/z.js` to a short name. */
function named(source) {
  const path = (source ?? "unnamed").replace(/^webpack:\/\/[^/]*\//, "").replace(/^(\.\.?\/)+/, "").replace(/\?.*$/, "");
  const inPackages = path.lastIndexOf("node_modules/");
  if (inPackages < 0) return path.startsWith("src/client") || path.startsWith("src/shared") ? "npm:next" : path;
  return `npm:${path.slice(inPackages + 13).split("/").slice(0, path.slice(inPackages + 13).startsWith("@") ? 2 : 1).join("/")}`;
}

const kbBySource = {};
let total = 0;
for (const file of scripts) {
  const code = readFileSync(join(dir, file), "utf8");
  const kb = gzipSync(code).length / 1024;
  total += kb;
  if (!existsSync(join(dir, `${file}.map`))) {
    kbBySource[`no map: ${file}`] = kb;
    continue;
  }
  const lines = code.split("\n");
  const chars = {};
  let last = null;
  const give = (line, column) => {
    if (!last) return;
    for (let at = last.line; at <= line; at++) {
      const from = at === last.line ? last.column : 0;
      const to = at === line ? column : lines[at - 1].length;
      chars[last.source] = (chars[last.source] ?? 0) + Math.max(0, to - from);
    }
  };
  eachMapping(new TraceMap(readFileSync(join(dir, `${file}.map`), "utf8")), (mapping) => {
    give(mapping.generatedLine, mapping.generatedColumn);
    last = { line: mapping.generatedLine, column: mapping.generatedColumn, source: named(mapping.source) };
  });
  give(lines.length, lines.at(-1).length);
  const all = Object.values(chars).reduce((sum, count) => sum + count, 0);
  for (const [source, count] of Object.entries(chars)) kbBySource[source] = (kbBySource[source] ?? 0) + (kb * count) / all;
}

const rows = Object.entries(kbBySource).sort((a, b) => b[1] - a[1]);
if (option("--json")) writeFileSync(option("--json"), JSON.stringify(Object.fromEntries(rows), null, 1));
console.log(`${route}: ${total.toFixed(1)} kB gzipped in ${scripts.length} scripts, ${rows.length} files\n`);
for (const [source, kb] of rows.slice(0, Number(option("--top") ?? 60))) console.log(`${kb.toFixed(2).padStart(7)}  ${source}`);
