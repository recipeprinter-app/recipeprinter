/**
 * Writes the same height in `vh` before every one in `dvh`, for browsers that
 * don't know `dvh` (Chrome before 108, Safari before 15.4) and would drop the
 * declaration. Everyone else uses the `dvh` line that follows. It runs after
 * Tailwind, so `h-dvh` and `max-h-[90dvh]` are covered too.
 *
 * It can't help a custom property: a browser keeps the last value it's given,
 * usable or not. Set those in `vh` and again inside `@supports (height: 100dvh)`.
 * Held by lib/dvhFallback.test.ts.
 */
const DVH = /(\d)dvh\b/g;

function onlyWhereSupported(decl) {
  for (let node = decl.parent; node; node = node.parent) {
    if (node.type === "atrule" && node.name === "supports" && node.params.includes("dvh")) return true;
  }
  return false;
}

module.exports = () => ({
  postcssPlugin: "dvh-fallback",
  OnceExit(root) {
    root.walkDecls((decl) => {
      if (decl.variable || !decl.value.includes("dvh") || onlyWhereSupported(decl)) return;
      const value = decl.value.replace(DVH, "$1vh");
      const before = decl.prev();
      if (value === decl.value || (before?.type === "decl" && before.prop === decl.prop && before.value === value)) return;
      decl.cloneBefore({ value });
    });
  },
});
module.exports.postcss = true;
