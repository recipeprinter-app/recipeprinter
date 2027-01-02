"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { PriceText } from "@/components/PriceText";
import { SearchField } from "@/components/SearchField";
import { ICON_SIZE, SpinnerIcon, XIcon } from "@/components/icons";
import { PROJECT_TYPES } from "@/components/projects/CreateProject";
import { ProjectPhotos } from "@/components/projects/ProjectTile";
import { PROJECT_TYPE_NAMES, type StartTarget } from "@/lib/myRecipes";
import { withRecipeCount } from "@/lib/importSelection";
import { projectListTitle } from "@/lib/projectLibrary";
import { STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";
import type { PrintProjectSummary } from "@/types/recipe";

/** More projects than this and there is a search over them. */
const SEARCH_FROM = 7;

/** Where recipes from My recipes go: a new project, or one they have. */
export function AddToProjectDialog({
  open,
  count,
  title,
  projects,
  ownsStudio,
  busy,
  error,
  onClose,
  onChoose,
}: {
  open: boolean;
  count: number;
  /** The recipe, when it is only one. */
  title?: string;
  projects: readonly PrintProjectSummary[];
  /** On Studio, so there is no price to say. Null while it isn't known. */
  ownsStudio: boolean | null;
  /** The one pressed, until the page goes. */
  busy: StartTarget | null;
  error?: string | null;
  onClose: () => void;
  onChoose: (target: StartTarget) => void;
}) {
  const [query, setQuery] = useState("");
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = projects.filter((project) => terms.every((term) => projectListTitle(project).toLowerCase().includes(term)));
  const busyId = typeof busy === "object" && busy ? busy.project.id : null;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissOnBackdropClick
      labelledBy="add-to-project-title"
      className="sheet-scrim"
      panelClassName="sheet sheet--sm"
      portal
    >
      <div>
        <h2 id="add-to-project-title" className="pr-10 text-cp-dialog-title font-bold tracking-tight">
          {withRecipeCount("Add", count)} to a project
        </h2>
        {title && <p className="mt-cp-1 truncate text-cp-small text-ink-soft">{title}</p>}
      </div>
      <button type="button" className="icon-close-btn absolute right-3 top-3" aria-label="Close" onClick={onClose}>
        <XIcon size={ICON_SIZE.md} />
      </button>
      <section aria-labelledby="add-to-new">
        <h3 id="add-to-new" className="field-label">New project</h3>
        <div className="grid grid-cols-3 gap-cp-2">
          {PROJECT_TYPES.map(({ type, icon: Icon }) => (
            <button
              key={type}
              type="button"
              className="project-choice project-choice--new"
              aria-busy={busy === type || undefined}
              onClick={() => onChoose(type)}
            >
              {busy === type ? <SpinnerIcon size={ICON_SIZE.lg} /> : <Icon size={ICON_SIZE.lg} />}
              {PROJECT_TYPE_NAMES[type]}
            </button>
          ))}
        </div>
        {ownsStudio === false && (
          <p className="mt-cp-2 text-cp-caption text-ink-soft">
            Cookbooks are free to preview. Studio, <PriceText>{`${STUDIO_PRICE_FALLBACKS.monthly}/month`}</PriceText>, lets you
            customize and download them.
          </p>
        )}
      </section>
      {projects.length > 0 && (
        <section aria-labelledby="add-to-yours">
          <h3 id="add-to-yours" className="field-label">Your projects</h3>
          {projects.length >= SEARCH_FROM && (
            <SearchField className="mb-cp-2" placeholder="Search projects" label="Search projects" value={query} onChange={setQuery} />
          )}
          <ul className="-mx-cp-2 flex flex-col">
            {shown.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className="project-choice"
                  aria-busy={busyId === project.id || undefined}
                  onClick={() => onChoose({ project })}
                >
                  <span className="project-choice__art"><ProjectPhotos project={project} most={1} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{projectListTitle(project)}</span>
                    <span className="block text-cp-caption text-ink-soft">
                      {project.kind !== "printProject" && "Cookbook · "}
                      {project.recipeCount} recipe{project.recipeCount === 1 ? "" : "s"}
                    </span>
                  </span>
                  {busyId === project.id && <SpinnerIcon size={ICON_SIZE.md} />}
                </button>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="text-cp-small text-ink-soft">No projects match.</p>}
        </section>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
    </Dialog>
  );
}
