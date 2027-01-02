"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import type { ImportKind } from "@/components/HomeKind";
import { PlusIcon, RecipeIcon } from "@/components/icons";
import { ProjectContents, type ReadProject } from "@/components/projects/ProjectContents";
import { ProjectTile, Tile, TileArt, TileFacts } from "@/components/projects/ProjectTile";
import { SavedWorkWaiting } from "@/components/SavedWorkWaiting";
import { track } from "@/lib/analytics";
import { COOKBOOKS_PAGE, isSinglePrint } from "@/lib/myRecipes";
import { watchSavedWork, type SavedRecipes, type SavedWork } from "@/lib/savedWork";
import { rememberSavedTiles } from "@/lib/savedWorkPlace";

/**
 * "Pick up where you left off", under the home page's import box, for a cook who has
 * saved something (Amelia, 2027-01-01): up to four of their latest recipe cards
 * under Print recipes, or cookbooks under Make a cookbook. With no cookbook yet,
 * that tab shows the recipes we keep for them and a cookbook to make from them.
 * Below the box, because most people come to start something new. Which, and
 * whose: lib/savedWork.ts.
 *
 * Both recipe tiles open the Recipes tab on /projects, the one list of a
 * cook's recipes; "Create a cookbook" opens it with every recipe chosen.
 */
const nothingRead: ReadProject = () => undefined;
export const RECIPES_PAGE = "/projects?view=recipes";

export function SavedWorkCard({
  kind,
  onOpen,
  onWarm,
}: {
  /** The tab over the import box. */
  kind: ImportKind;
  /** Goes to a page of the workspace. False when something else is already opening. */
  onOpen: (page: string) => boolean;
  /** Prefetches /print on first touch, same as the import panel. */
  onWarm?: () => void;
}) {
  const [work, setWork] = useState<SavedWork>({ state: "none" });
  const [kept, setKept] = useState<{ of: SavedWork; recipes: SavedRecipes | null } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  // Before it paints, so the place held while this loaded never closes up.
  useLayoutEffect(() => watchSavedWork(setWork), []);

  const ready = work.state === "ready" ? work : null;
  const projects = ready ? (kind === "cookbook" ? ready.cookbooks : ready.cards) : [];
  const wantsRecipes = Boolean(ready) && kind === "cookbook" && projects.length === 0;
  useEffect(() => {
    if (!wantsRecipes || work.state !== "ready") return;
    let current = true;
    work.recipes().then(
      (recipes) => current && setKept({ of: work, recipes }),
      () => current && setKept({ of: work, recipes: null }),
    );
    return () => {
      current = false;
    };
  }, [wantsRecipes, work]);
  // Only ever the recipes of whoever is here now.
  const recipes = wantsRecipes && kept?.of === work ? kept.recipes : null;

  const card = projects.length > 0 ? kind : recipes ? "recipes" : null;
  const signedIn = Boolean(ready?.signedIn);
  const count = recipes?.count ?? projects[0]?.recipeCount ?? 0;
  const counted = useRef(new Set<string>());
  const showing = card && [card, signedIn, ...projects.map(({ id }) => id)].join();
  useEffect(() => {
    if (!card || !showing || counted.current.has(showing)) return;
    counted.current.add(showing);
    track("saved_work_card_shown", { card, signedIn, recipes: count, projects: projects.length });
    // Once for each thing it shows, however often the tabs are changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  const lookingForRecipes = wantsRecipes && kept?.of !== work;
  // What to hold room for next time.
  const tiles = recipes ? 2 : projects.length;
  useEffect(() => {
    if (work.state === "ready" && !lookingForRecipes) rememberSavedTiles(kind, tiles);
  }, [work, lookingForRecipes, kind, tiles]);

  if (work.state === "waiting" || lookingForRecipes) return <SavedWorkWaiting covers={kind === "cookbook"} />;
  if (!card) return null;

  const pressed = (choice: "open_project" | "see_all" | "see_recipes" | "create_cookbook", holds = count) =>
    track("saved_work_card_pressed", { card, choice, signedIn, recipes: holds });

  /** Through the workspace, which lets the press show before the page goes. A
      press that asks for a new tab is the browser's. */
  const openHere = (event: MouseEvent, id: string, page: string, holds: number) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!onOpen(page)) return;
    setOpening(id);
    pressed("open_project", holds);
  };

  return (
    <ProjectContents.Provider value={ready?.inFull ?? nothingRead}>
    <section
      aria-labelledby="saved-work-heading"
      className="saved-work"
      onPointerDownCapture={onWarm}
      onFocusCapture={onWarm}
    >
      <div className="saved-work__head">
        <h2 id="saved-work-heading" className="text-cp-h2 font-extrabold tracking-[-0.02em]">
          Pick up where you left off
        </h2>
        {/* Signed out, /projects has no list to see: it asks for a sign-in. */}
        {signedIn && !recipes ? (
          <Link href={kind === "cookbook" ? COOKBOOKS_PAGE : RECIPES_PAGE} className="btn btn-ghost btn-compact saved-work__all sm:-mr-cp-3" onClick={() => pressed("see_all")}>
            {kind === "cookbook" ? "View all cookbooks" : "View all recipes"}
          </Link>
        ) : (
          !signedIn && <span className="text-cp-small text-ink-soft">Saved in this browser</span>
        )}
      </div>
      <ul className={`project-tiles project-tiles--row${kind === "cookbook" ? " project-tiles--covers" : ""}`}>
        {!recipes ? (
          projects.map((project) => {
            const page = `/print?project=${encodeURIComponent(project.id)}`;
            return (
              <li key={project.id}>
                <ProjectTile
                  project={project}
                  href={page}
                  opening={opening === project.id}
                  onOpen={(event) => openHere(event, project.id, page, project.recipeCount)}
                >
                  {/* One recipe is its name and photo; a collection or a book is counted. */}
                  <TileFacts count={isSinglePrint(project) ? undefined : project.recipeCount} project={project} />
                </ProjectTile>
              </li>
            );
          })
        ) : (
          <>
            <li>
              <Tile
                title="My recipes"
                href={RECIPES_PAGE}
                onClick={() => pressed("see_recipes")}
                art={<TileArt urls={recipes.photos} icon={<RecipeIcon size={24} />} />}
              >
                {recipes.count}
                {recipes.more && "+"} recipes, ready to use again
              </Tile>
            </li>
            <li>
              <Tile
                title="Create a cookbook"
                href={`${RECIPES_PAGE}&choose=all`}
                onClick={() => pressed("create_cookbook")}
                art={<TileArt icon={<PlusIcon size={24} />} />}
              >
                From the recipes you’ve saved
              </Tile>
            </li>
          </>
        )}
      </ul>
    </section>
    </ProjectContents.Provider>
  );
}
