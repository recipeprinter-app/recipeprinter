import type { LibraryRow } from "@/lib/recipeLibrary";
import { shortAgo } from "@/lib/savedAgo";
import type { PrintProjectSummary } from "@/types/recipe";

/**
 * What /projects ("My recipes") shows and where its buttons go: pure rules, so
 * the page can't decide them twice.
 */

export type LibraryView = "all" | "recipes" | "projects";

/** Which projects the Projects view shows. One saved with no kind is an older
    cookbook. */
export type ProjectFilter = "all" | "cookbook" | "printProject";

/** The cookbooks, and nothing else. */
export const COOKBOOKS_PAGE = "/projects?view=projects&show=cookbooks";
export function projectFilterFrom(search: string): ProjectFilter {
  const asked = new URLSearchParams(search).get("show");
  return asked === "cookbooks" ? "cookbook" : asked === "recipes" ? "printProject" : "all";
}

/** The address that opens /projects as it is now. */
export function projectsAddress(view: LibraryView, filter: ProjectFilter): string {
  const show = view !== "projects" || filter === "all" ? "" : `&show=${filter === "cookbook" ? "cookbooks" : "recipes"}`;
  return view === "all" ? "/projects" : `/projects?view=${view}${show}`;
}

/** The view an address asks for. All unless it names another. */
export function viewFrom(search: string): LibraryView {
  const asked = new URLSearchParams(search).get("view");
  return asked === "recipes" || asked === "projects" ? asked : "all";
}

/** What a new project can be: the home page's two tabs. Never cards apart from
    full pages, which is only a size, changed at any time in /print (Amelia,
    2027-01-02). */
export type ProjectType = "cookbook" | "recipes";
export const PROJECT_TYPE_NAMES: Record<ProjectType, string> = {
  cookbook: "Make a cookbook",
  recipes: "Print recipes",
};

/** What a saved project is called in a list: the two tabs, in a word each. */
export function projectLabel(project: Pick<PrintProjectSummary, "kind">): string {
  return project.kind === "printProject" ? "Recipes" : "Cookbook";
}

/** One recipe set up to print: a saved print of a recipe, not a collection. */
export function isSinglePrint(project: Pick<PrintProjectSummary, "kind" | "recipeCount">): boolean {
  return project.kind === "printProject" && project.recipeCount === 1;
}

/**
 * The projects to list, and the prints left to their recipe.
 *
 * Every cookbook and every collection is listed. A single print is reached by
 * printing its recipe, but ONLY while a recipe on the page really leads to it:
 * one whose recipe was deleted, couldn't be read, or is already printed by a
 * newer one is listed like any project, so no saved work is ever out of reach.
 * `settled` is whether every project has been read; until then the unread ones
 * are held back rather than shown and taken away.
 */
export function shelve(
  projects: readonly PrintProjectSummary[],
  rows: readonly LibraryRow[],
  settled: boolean,
): { listed: PrintProjectSummary[]; printOf: Map<string, string> } {
  const singles = new Map(projects.filter(isSinglePrint).map((project) => [project.id, project]));
  const printOf = new Map<string, string>();
  const reached = new Set<string>();
  for (const row of rows) {
    const newest = row.projects
      .flatMap((ref) => singles.get(ref.id) ?? [])
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    if (!newest) continue;
    printOf.set(row.key, newest.id);
    reached.add(newest.id);
  }
  return {
    listed: projects.filter((project) => !singles.has(project.id) || (settled && !reached.has(project.id))),
    printOf,
  };
}

/** Every name a row goes by. Its `key` can change as a project's copy of it
    arrives, and a recipe ticked before that has to stay ticked. */
export function rowIds(row: Pick<LibraryRow, "key" | "libraryDocIds">): string[] {
  return [row.key, ...row.libraryDocIds];
}

/** Whether a project has a copy of this recipe already. */
export function isIn(row: Pick<LibraryRow, "projects">, projectId: string): boolean {
  return row.projects.some((ref) => ref.id === projectId);
}

/** When a recipe joined the list, which is the list's order, and where it came
    from. Not "edited": all that is known of that is its project's last save,
    which any other change to the project moves. */
export function recipeDetail(row: Pick<LibraryRow, "addedAt" | "sourceHost">): string {
  return [row.addedAt > 0 && `Added ${shortAgo(row.addedAt)}`, row.sourceHost].filter(Boolean).join(" · ");
}

/** What a cook asked to do with recipes: print them, start a project of them,
    or add them to one they have. Always separate copies (lib/recipeLibrary). */
export type StartTarget = ProjectType | "print" | { project: PrintProjectSummary };
