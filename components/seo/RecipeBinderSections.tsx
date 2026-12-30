import { LandingSection } from "@/components/seo/LandingFrame";

/** Ways to group a binder, as plain text: this section helps someone decide,
    so no pills, icons, cards or pictures (Amelia, 2026-12-30). */
const groupings = [
  { title: "By meal", body: "Breakfast, lunch, dinner, appetizers, sides, soups, salads and desserts." },
  { title: "By occasion", body: "Quick weeknight dinners, meal prep, holidays, entertaining and seasonal recipes." },
  { title: "By collection", body: "Family favorites, Grandma's recipes, baking, favorite cuisines and recipes to try." },
];

export function RecipeBinderSections() {
  return (
    <LandingSection
      id="binder-organization-heading"
      heading="Recipe binder categories and organization ideas"
      lede="Not sure how to organize your recipe binder? Here are a few ways to group your recipes based on how you cook."
    >
      <div className="grid gap-cp-5 sm:grid-cols-3 sm:gap-cp-6">
        {groupings.map((grouping) => (
          <div key={grouping.title}>
            <h3 className="text-cp-body-lg font-extrabold leading-snug tracking-[-0.02em]">{grouping.title}</h3>
            <p className="mt-cp-2 text-cp-body text-ink-soft leading-relaxed">{grouping.body}</p>
          </div>
        ))}
      </div>
      <p className="mt-cp-6 text-cp-body text-ink-soft leading-relaxed">
        Start with a few broad categories. You can always add new sections or rearrange your recipes as your collection grows.
      </p>
    </LandingSection>
  );
}
