"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useState, type MouseEvent } from "react";
import { BookIcon } from "@/components/icons";
import { track } from "@/lib/analytics";
import { projectListTitle } from "@/lib/projectLibrary";
import { watchSavedWork, type SavedWork } from "@/lib/savedWork";

/**
 * Under the home page's import box, for a cook who has saved something: their
 * cookbook to go back to, or the recipes we keep for them and a cookbook to
 * make from them (Amelia, 2027-01-01). Below the box, because most people come
 * to print something new. Which, and whose: lib/savedWork.ts.
 *
 * Both recipe buttons open the Recipes tab on /projects, the one list of a
 * cook's recipes; "Create a cookbook" opens it with every recipe chosen.
 */
export const RECIPES_PAGE = "/projects?view=recipes";

export function SavedWorkCard({
  onOpen,
  onWarm,
}: {
  /** Goes to a page of the workspace. False when something else is already opening. */
  onOpen: (page: string) => boolean;
  /** Prefetches /print on first touch, same as the import panel. */
  onWarm?: () => void;
}) {
  const [work, setWork] = useState<SavedWork>({ state: "none" });
  const [opening, setOpening] = useState(false);
  // Before it paints, so the place held while this loaded never closes up.
  useLayoutEffect(() => watchSavedWork(setWork), []);

  const shown = work.state === "cookbook" || work.state === "recipes" ? work : null;
  const card = shown?.state;
  const signedIn = Boolean(shown?.signedIn);
  const recipes = shown ? (shown.state === "cookbook" ? shown.project.recipeCount : shown.count) : 0;
  const cookbookId = shown?.state === "cookbook" ? shown.project.id : undefined;
  useEffect(() => {
    if (card) track("saved_work_card_shown", { card, signedIn, recipes });
    // Once for each thing it shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, cookbookId, signedIn]);

  if (work.state === "waiting") return <div aria-hidden className="saved-work saved-work--waiting mt-cp-6" />;
  if (!shown) return null;

  const pressed = (choice: "open_cookbook" | "see_recipes" | "create_cookbook") =>
    track("saved_work_card_pressed", { choice, signedIn, recipes });

  if (shown.state === "cookbook") {
    const { project } = shown;
    const page = `/print?project=${encodeURIComponent(project.id)}`;
    /** Through the workspace, which lets the press show before the page goes.
        A press that asks for a new tab is the browser's. */
    const openHere = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!onOpen(page)) return;
      setOpening(true);
      pressed("open_cookbook");
    };
    return (
      <section
        aria-labelledby="saved-work-heading"
        className="saved-work mt-cp-6"
        onPointerDownCapture={onWarm}
        onFocusCapture={onWarm}
      >
        <Photos urls={project.coverThumbs} cookbook />
        <div className="min-w-0">
          <h2 id="saved-work-heading" className="text-cp-small font-semibold text-ink-soft">
            Continue your cookbook
          </h2>
          <p className="line-clamp-2 break-words text-cp-h2 font-bold leading-snug text-ink">{projectListTitle(project)}</p>
          <p className="mt-cp-1 text-cp-small text-ink-soft">
            {[
              counted(project.recipeCount, "recipe"),
              (project.sections?.length ?? 0) > 1 && counted(project.sections.length, "chapter"),
              !signedIn && "Saved in this browser",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="saved-work__actions">
          <Link href={page} prefetch={false} className="btn btn-secondary" aria-busy={opening || undefined} onClick={openHere}>
            {opening ? "Opening…" : "Open cookbook"}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="saved-work-heading" className="saved-work mt-cp-6">
      <Photos urls={shown.photos} />
      <div className="min-w-0">
        <h2 id="saved-work-heading" className="text-cp-h2 font-bold leading-snug text-ink">
          Your recipes
        </h2>
        <p className="mt-cp-1 text-cp-small text-ink-soft">
          {shown.count}
          {shown.more && "+"} recipes saved {signedIn ? "to your account" : "in this browser"}, ready to use again.
        </p>
      </div>
      <div className="saved-work__actions">
        <Link href={RECIPES_PAGE} className="btn btn-ghost" onClick={() => pressed("see_recipes")}>
          See recipes
        </Link>
        <Link href={`${RECIPES_PAGE}&choose=all`} className="btn btn-secondary" onClick={() => pressed("create_cookbook")}>
          Create a cookbook
        </Link>
      </div>
    </section>
  );
}

const counted = (count: number, what: string) => `${count} ${what}${count === 1 ? "" : "s"}`;

/** A cookbook's first photo, or four of the recipes' (one when there are
    fewer), or a book where none loads: a photo picked from this device is only
    an address that ended with its page. */
function Photos({ urls, cookbook = false }: { urls: readonly string[] | undefined; cookbook?: boolean }) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const good = (urls ?? []).filter((url) => !url.startsWith("blob:") && !failed.includes(url));
  const four = !cookbook && good.length >= 4;
  return (
    <div
      aria-hidden
      className={`saved-work__photos${cookbook ? " saved-work__photos--cookbook" : ""}${four ? " saved-work__photos--four" : ""}`}
    >
      {good.slice(0, four ? 4 : 1).map((url) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed((current) => [...current, url])} />
      ))}
      {good.length === 0 && <BookIcon size={24} />}
    </div>
  );
}
