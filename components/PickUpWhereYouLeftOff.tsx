"use client";

import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";
import { BookIcon } from "@/components/icons";
import { track } from "@/lib/analytics";
import { watchPickUp, type PickUp } from "@/lib/pickUpProject";
import { projectListTitle } from "@/lib/projectLibrary";
import { askToSignInAndSave } from "@/lib/saveIntent";
import { savedAgo } from "@/lib/savedAgo";
import type { PrintProjectSummary } from "@/types/recipe";

/**
 * The home page's way back to the last thing a cook was working on (Amelia,
 * 2026-12-31). Under the import box, because most people come to print
 * something new and a card above it would move the box under their finger.
 * Nothing opens by itself. Which project, and whose: lib/pickUpProject.ts.
 *
 * It holds its place while the account is read, so the photos below don't move
 * when it fills in.
 */
const TEXT_LINK = "font-semibold text-ink underline underline-offset-2 touch:-my-3 touch:inline-block touch:py-3";

export function PickUpWhereYouLeftOff({
  onOpen,
  onWarm,
}: {
  /** Goes to a page of the workspace. False when something else is already opening. */
  onOpen: (page: string) => boolean;
  /** Prefetches /print on first touch, same as the import panel. */
  onWarm?: () => void;
}) {
  const [pickUp, setPickUp] = useState<PickUp>({ state: "none" });
  const [opening, setOpening] = useState(false);
  useEffect(() => watchPickUp(setPickUp), []);

  const project = pickUp.state === "project" ? pickUp.project : null;
  const signedIn = pickUp.state === "project" && pickUp.signedIn;
  const cookbook = project?.kind !== "printProject";
  const projectId = project?.id;
  const recipes = project?.recipeCount ?? 0;
  useEffect(() => {
    if (projectId) track("pick_up_shown", { signedIn, cookbook, recipes });
    // Once for each project it names.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, signedIn]);

  if (pickUp.state === "none") return null;

  const page = `/print?project=${encodeURIComponent(projectId ?? "")}`;
  /** Through the workspace, which lets the press show before the page goes. */
  function open(choice: "open" | "sign_in") {
    if (!projectId || !onOpen(page)) return;
    setOpening(true);
    if (choice === "sign_in") askToSignInAndSave(projectId);
    track("pick_up_pressed", { choice, signedIn, cookbook });
  }
  /** A press that asks for a new tab is the browser's. */
  function openHere(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open("open");
  }

  return (
    <section
      aria-labelledby="pick-up-heading"
      aria-busy={pickUp.state === "waiting" || undefined}
      className="rp-pick-up mt-cp-6"
      onPointerDownCapture={onWarm}
      onFocusCapture={onWarm}
    >
      <Cover project={project} />
      <div className="min-w-0">
        <h2 id="pick-up-heading" className="text-cp-small font-semibold text-ink-soft">
          Pick up where you left off
        </h2>
        {project ? (
          <>
            <p className="line-clamp-2 break-words text-cp-h2 font-bold leading-snug text-ink">{projectListTitle(project)}</p>
            <p className="mt-cp-1 text-cp-small text-ink-soft">{details(project)}</p>
            <p className="mt-cp-1 text-cp-small text-ink-soft">
              {signedIn ? (
                <Link
                  href="/projects"
                  className={TEXT_LINK}
                  onClick={() => track("pick_up_pressed", { choice: "all_projects", signedIn, cookbook })}
                >
                  See all projects
                </Link>
              ) : (
                <>
                  Only saved in this browser.{" "}
                  <button type="button" className={`border-0 bg-transparent p-0 ${TEXT_LINK}`} onClick={() => open("sign_in")}>
                    Sign in to keep it
                  </button>
                </>
              )}
            </p>
          </>
        ) : (
          <p className="text-cp-body text-ink">
            {pickUp.state === "unread" ? "We couldn’t load your projects just now." : "Finding your latest project…"}
          </p>
        )}
      </div>
      {project ? (
        <Link
          href={page}
          prefetch={false}
          className="rp-pick-up__open btn btn-secondary"
          aria-busy={opening || undefined}
          onClick={openHere}
        >
          {opening ? "Opening…" : openLabel(project)}
        </Link>
      ) : (
        pickUp.state === "unread" && (
          <Link href="/projects" className="rp-pick-up__open btn btn-secondary">
            See all projects
          </Link>
        )
      )}
    </section>
  );
}

function openLabel({ kind, recipeCount }: PrintProjectSummary): string {
  if (kind !== "printProject") return "Open cookbook";
  return recipeCount === 1 ? "Open recipe" : "Open recipe cards";
}

/** "Cookbook · 24 recipes · Edited yesterday", or for one recipe "1 recipe · Edited yesterday". */
function details(project: PrintProjectSummary): string {
  const count = project.recipeCount;
  const edited = Number(project.updatedAt ?? project.createdAt);
  return [
    project.kind !== "printProject" ? "Cookbook" : count !== 1 && "Recipe cards",
    count > 0 && `${count} recipe${count === 1 ? "" : "s"}`,
    edited > 0 && `Edited ${savedAgo(edited)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Its first photo, or a book where there is none or it won't load: a photo
    picked from this device is only an address that ended with its page. */
function Cover({ project }: { project: PrintProjectSummary | null }) {
  const photo = project?.coverThumbs?.find((url) => !url.startsWith("blob:"));
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <div aria-hidden className="rp-pick-up__cover">
      {photo && photo !== failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailed(photo)} />
      ) : (
        project && <BookIcon size={24} />
      )}
    </div>
  );
}
