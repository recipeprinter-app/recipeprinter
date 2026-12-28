// The sample cookbook the "See how it works" video is made from: recipes
// written for it, each with one of our own food photos (photos/), so no page
// or thumbnail in the video is empty.
// Exports the /print hand-off link (lib/printHandoff.ts) for it.
import zlib from "node:zlib";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

export const PHOTO_HOST = "https://photos.recipe-demo.test";
const PHOTO_FILES = { d1: "chicken-bowl", d2: "salmon-bowl", d3: "pizza", s2: "mint-cookies" };

const RECIPES = {
  d1: ["Hot Honey Chicken Power Bowl", "4", "45 min",
    "Sweet, spicy and gone in ten minutes. Make extra hot honey, because somebody always asks for more.",
    ["1 1/2 lb boneless chicken thighs", "2 sweet potatoes, cubed", "1 lb Brussels sprouts, halved", "3 tbsp olive oil", "1/4 cup hot honey", "1 tsp smoked paprika", "1/2 tsp garlic powder", "1 tsp kosher salt", "2 cups cooked brown rice", "1 avocado, sliced", "1/2 cup pickled red onions", "1 lime, cut in wedges"],
    ["Heat the oven to 425°F and line a large sheet pan.", "Toss the sweet potatoes and sprouts with 2 tablespoons of the oil and half the salt. Roast 25 minutes, stirring once, until the edges are dark and crisp.", "Season the chicken with the paprika, garlic powder and the rest of the salt.", "Sear the chicken in the rest of the oil over medium-high heat, 5 to 6 minutes a side.", "Pour in the hot honey for the last minute and turn the chicken until it's sticky all over. Rest 5 minutes, then slice.", "Build the bowls: rice, chicken, vegetables, avocado and pickled onions. Squeeze the lime over everything."]],
  d2: ["Honey Garlic Salmon Bowls", "4", "30 min",
    "Our Tuesday night dinner. The green onions go in the same pan, so there's only one thing to wash.",
    ["1 1/2 lb salmon, skinned and cubed", "3 tbsp soy sauce", "2 tbsp honey", "3 cloves garlic, minced", "1 tsp grated ginger", "1 tbsp rice vinegar", "2 tbsp olive oil", "2 bunches green onions, trimmed", "2 cups cooked white rice", "1 tbsp sesame seeds", "Chili crisp, for serving"],
    ["Whisk the soy sauce, honey, garlic, ginger and vinegar in a small bowl.", "Pat the salmon dry. Heat 1 tablespoon of the oil in a large skillet over medium-high heat.", "Sear the salmon 2 minutes a side, until golden, and move it to a plate.", "Char the green onions in the rest of the oil, 3 to 4 minutes, and set them aside.", "Pour the sauce into the pan and simmer 1 minute, until it coats a spoon. Turn the salmon in it.", "Serve over rice with the green onions, sesame seeds and as much chili crisp as you like."]],
  d3: ["Margherita Pizza", "2 pizzas", "2 hr",
    "Friday night, every Friday night. The dough doubles well, and the second batch freezes.",
    ["500 g 00 flour", "325 g warm water", "10 g salt", "1/2 tsp instant yeast", "1 can San Marzano tomatoes", "1 clove garlic, grated", "8 oz fresh mozzarella, torn", "1/4 cup grated Parmesan", "1 handful fresh basil", "2 tbsp olive oil"],
    ["Mix the flour, water, salt and yeast. Knead 10 minutes, until smooth and springy.", "Cover and let rise 1 1/2 hours, until doubled. Divide in two and rest 15 minutes.", "Heat the oven as hot as it goes with a stone or steel inside.", "Crush the tomatoes by hand with the garlic and a pinch of salt.", "Stretch each ball thin, leaving a thick edge. Top with tomatoes, mozzarella, Parmesan and a drizzle of oil.", "Bake 6 to 8 minutes, until blistered. Finish with the basil."]],
  s2: ["Chocolate Mint Cookies", "24 cookies", "1 hr",
    "The ones that disappear first every December. Hide a few for yourself.",
    ["1 cup butter, softened", "1 cup sugar", "1 egg", "1 tsp peppermint extract", "2 cups flour", "1/2 cup cocoa powder", "1/2 tsp baking soda", "1/4 tsp salt", "1 1/2 cups chocolate chips", "1 tbsp coconut oil", "Holiday sprinkles"],
    ["Cream the butter and sugar until fluffy, then beat in the egg and peppermint.", "Mix in the flour, cocoa, baking soda and salt. Chill the dough 30 minutes.", "Heat the oven to 350°F and line two baking sheets.", "Roll into balls, flatten slightly and bake 9 minutes. Cool completely.", "Melt the chocolate chips with the coconut oil, stirring until smooth.", "Spoon chocolate over each cookie and add the sprinkles before it sets."]],
};

/** The hand-off link, and every sample recipe by id (for one imported on camera). */
export function demoDeck(app, origin, dir, { omit = [], template = "document", fontScale } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const photos = {};
  for (const [id, name] of Object.entries(PHOTO_FILES)) {
    const src = join(app, "tools/cookbook-demo/photos", `${name}.jpg`);
    // A full page photo is shown about 700 pixels wide at the recording's scale.
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", src, "-vf", "scale='min(1500,iw)':-2", "-q:v", "4", join(dir, `${name}.jpg`)]);
    // A web address the recording browser answers itself (session.mjs
    // `servePhotos`): photos inside the link get uploaded when the book saves,
    // which crashes the storage emulator.
    photos[id] = `${PHOTO_HOST}/${name}.jpg`;
  }
  const recipes = Object.fromEntries(Object.entries(RECIPES).map(([id, [title, servings, totalTime, description, ingredients, steps]]) => [id, {
    title, servings, totalTime, description, image: photos[id],
    ingredients: ingredients.map((raw) => ({ raw })),
    instructions: steps.map((text, i) => ({ step: i + 1, text })),
  }]));
  const keep = (ids) => ids.filter((id) => !omit.includes(id));
  const items = keep(Object.keys(RECIPES)).map((id) => ({
    id, method: "manual", source: "handoff", status: "ready", title: recipes[id].title, addedAt: 1, recipe: recipes[id],
  }));
  const meta = {
    cookbookMode: true, projectId: "demo-book-1",
    cover: { title: "Our Family Cookbook", subtitle: "Recipes worth keeping", author: "The Parker Family", template,
      layout: "collage", gridImages: [photos.s2, photos.d3, photos.d2, photos.d1], photoPlacement: "background" },
    photoStyle: "full",
    sections: [
      { id: "c2", title: "Weeknight Dinners", itemIds: keep(["d2", "d1", "d3", "s2"]) },
      { id: "c3", title: "Sweets", itemIds: [] },
    ],
  };
  const settings = JSON.stringify({ cookbookTemplate: template, ...(fontScale ? { fontScale } : {}) });
  const packed = zlib.deflateSync(Buffer.from(JSON.stringify({ v: 1, items, meta, settings })), { level: 9 }).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { url: `${origin}/print?handoff=1&v=1#rp=${packed}`, recipes };
}
