import { readFileSync } from "node:fs";
import postcss, { type Rule } from "postcss";
import { describe, expect, it } from "vitest";

/**
 * An X that sits on a photo can be seen, whatever the photo. The upgrade
 * dialogs' was a soft grey X on a 60% white circle, so a dark picture showed
 * through the circle and left the X at about 2:1 (Amelia, 2026-12-29).
 *
 * The rule, for every close or remove button that draws its own circle: the X
 * is at least 3:1 (WCAG 1.4.11) against that circle with any photo behind it,
 * at rest and on hover. Black and white are the extremes a photo can be; the
 * red-brown is the one it was reported on.
 */
const PHOTOS: Record<string, Rgb> = { black: [0, 0, 0], white: [255, 255, 255], "red-brown": [72, 36, 30] };
/** Buttons whose whole job is an X, by class name. */
const X_BUTTON = /\.(icon-close-btn|dropzone__remove|image-picker__edit|[\w-]+__close)(?![\w-]*(label|icon))/;
/** On a banner's own solid colour, never over a photo. */
const ON_A_BANNER = /\.rp-(sale|gift)-banner__close|\.rp-signin-hint__close/;

type Rgb = [number, number, number];
type Rgba = { rgb: Rgb; a: number };

const roots = ["app/globals.css", "app/print/print.css"].map((file) => postcss.parse(readFileSync(file, "utf8")));

const tokens = new Map<string, string>();
roots[0].walkRules(":root", (rule) => {
  rule.walkDecls(/^--cp-/, (decl) => {
    if (!tokens.has(decl.prop)) tokens.set(decl.prop, decl.value);
  });
});

function color(value: string): Rgba {
  const v = value.trim();
  if (v === "transparent" || v === "none") return { rgb: [0, 0, 0], a: 0 };
  const token = /^var\((--[\w-]+)\)$/.exec(v);
  if (token) return color(tokens.get(token[1])!);
  if (/^#[0-9a-f]{6}$/i.test(v)) return { rgb: [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as Rgb, a: 1 };
  const mix = /^color-mix\(in srgb, (.+) ([\d.]+)%, (.+)\)$/.exec(v);
  if (mix) {
    const [one, two, share] = [color(mix[1]), color(mix[3]), Number(mix[2]) / 100];
    const a = one.a * share + two.a * (1 - share);
    return { a, rgb: one.rgb.map((c, i) => (a ? (c * one.a * share + two.rgb[i] * two.a * (1 - share)) / a : 0)) as Rgb };
  }
  throw new Error(`Can't read the colour "${v}"`);
}

const over = (top: Rgba, under: Rgb) => top.rgb.map((c, i) => c * top.a + under[i] * (1 - top.a)) as Rgb;

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [a, b]
    .map((rgb) => {
      const [r, g, bl] = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    })
    .sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const declared = (rule: Rule, prop: string) => {
  let value: string | undefined;
  rule.each((node) => {
    if (node.type === "decl" && node.prop === prop) value = node.value;
  });
  return value;
};

describe("an X on a photo", () => {
  it("is at least 3:1 against its circle, over any photo", () => {
    const circles: string[] = [];
    const faint: string[] = [];
    // A button that names no colour of its own has the shared close X's.
    let sharedInk = "";
    roots[0].walkRules((rule) => {
      if (rule.selectors.includes(".icon-close-btn")) sharedInk = declared(rule, "color") ?? sharedInk;
    });
    // A hover that changes only the circle keeps the button's own X.
    const inks = new Map<string, string>();
    for (const root of roots) {
      root.walkRules(X_BUTTON, (rule) => {
        if (ON_A_BANNER.test(rule.selector)) return;
        const own = declared(rule, "color");
        for (const selector of rule.selectors) {
          const button = selector.replace(/:hover|:not\(:disabled\)/g, "");
          if (own) inks.set(button, own);
          const background = declared(rule, "background");
          if (!background || color(background).a === 0 || !X_BUTTON.test(selector)) continue;
          // `.icon-button`'s own box, which `.icon-close-btn` takes off again.
          if (selector === ".icon-close-btn") continue;
          circles.push(selector);
          const ink = color(own ?? inks.get(button) ?? sharedInk);
          for (const [photo, under] of Object.entries(PHOTOS)) {
            const circle = over(color(background), under);
            const ratio = contrast(over(ink, circle), circle);
            if (ratio < 3) faint.push(`${selector} over ${photo}: ${ratio.toFixed(2)}`);
          }
        }
      });
    }
    // The dialogs', the photo picker's and the import box's.
    expect(circles.length).toBeGreaterThanOrEqual(3);
    expect(faint).toEqual([]);
  });
});
