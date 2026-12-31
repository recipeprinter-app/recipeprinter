/**
 * The doors that sell adding recipes to a job. Add more, and the quiet line in
 * Change recipe shown to a cook printing one recipe after another
 * (components/print/SeveralRecipesLine). They open the same offer; each keeps
 * its own id so what they lead to is read apart (docs/post-release-evaluation.md).
 */
export const ADD_MORE_TRIGGER = "add_more_recipes";
export const CHANGE_RECIPE_TRIGGER = "change_recipe";

export function isAddMoreTrigger(trigger: string): boolean {
  return trigger === ADD_MORE_TRIGGER || trigger === CHANGE_RECIPE_TRIGGER;
}
