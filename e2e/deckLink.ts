import { strToU8, zlibSync } from "fflate";

const recipe = (id: string, title: string) => ({
  id,
  method: "url",
  source: "example.com",
  status: "ready",
  title,
  recipe: {
    title,
    ingredients: ["2 tbsp olive oil", "1 onion, diced"].map((raw) => ({ raw })),
    instructions: ["Heat the oil.", "Cook the onion."].map((text, i) => ({ step: i + 1, text })),
  },
});

/** A hand-off link to a deck of five recipes: no import, no account. */
export function deckLink(meta: object, more: object[] = []): string {
  const items = [...["Tomato Pasta", "Lemon Cake", "Bean Soup", "Apple Pie", "Corn Bread"].map((title, i) => recipe(`p${i}`, title)), ...more];
  const bytes = zlibSync(strToU8(JSON.stringify({ v: 1, items, meta, settings: null })), { level: 9 });
  return `/print?handoff=1#rp=${Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
