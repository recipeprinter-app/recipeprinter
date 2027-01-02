"use client";

import { useState, type ReactNode } from "react";
import { Dialog } from "@/components/Dialog";
import { PriceText } from "@/components/PriceText";
import { SearchField } from "@/components/SearchField";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ICON_SIZE, PlusIcon, SpinnerIcon, XIcon } from "@/components/icons";
import { PROJECT_TYPES } from "@/components/projects/CreateProject";
import { ProjectArt } from "@/components/projects/ProjectTile";
import { PROJECT_TYPE_NAMES, projectType, type StartTarget } from "@/lib/myRecipes";
import { projectListTitle } from "@/lib/projectLibrary";
import { STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";
import type { PrintProjectSummary } from "@/types/recipe";

/** From this many projects there is a search over them. */
const SEARCH_FROM = 3;

/** What the dialog shows: their projects, what a new one can be, or a new
    cookbook's price, said once a cookbook is what they chose (Amelia, 2027-01-02). */
type Step = "projects" | "new" | "cookbook";

/** Where recipes from My recipes go: a new project, or one they have. */
export function AddToProjectDialog({
  open,
  count,
  title,
  projects,
  alreadyIn,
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
  /** How many of the recipes a project has already. */
  alreadyIn: (project: PrintProjectSummary) => number;
  /** On Studio, so there is no price to say. Null while it isn't known. */
  ownsStudio: boolean | null;
  /** The one pressed, until the page goes. */
  busy: StartTarget | null;
  error?: string | null;
  onClose: () => void;
  onChoose: (target: StartTarget) => void;
}) {
  const [query, setQuery] = useState("");
  const [asked, setStep] = useState<Step>("projects");
  /** A step was changed here, so the next one takes the focus its button had. */
  const [moved, setMoved] = useState(false);
  const step = asked === "projects" && projects.length === 0 ? "new" : asked;
  const goTo = (next: Step) => {
    setMoved(true);
    setStep(next);
  };
  const close = () => {
    setQuery("");
    setStep("projects");
    setMoved(false);
    onClose();
  };
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = projects.filter((project) => terms.every((term) => projectListTitle(project).toLowerCase().includes(term)));
  const busyId = typeof busy === "object" && busy ? busy.project.id : null;
  return (
    <Dialog
      open={open}
      onClose={close}
      dismissOnBackdropClick
      labelledBy="add-to-project-title"
      className="sheet-scrim"
      panelClassName="sheet sheet--sm"
      portal
    >
      <div className="flex items-start gap-cp-2 pr-10">
        {step !== "projects" && (step === "cookbook" || projects.length > 0) && (
          <button
            key={step}
            type="button"
            className="icon-button icon-button--bare -ml-cp-2 flex-none"
            aria-label="Back"
            autoFocus={moved}
            onClick={() => goTo(step === "cookbook" ? "new" : "projects")}
          >
            <ChevronLeftIcon size={ICON_SIZE.md} />
          </button>
        )}
        <div className="min-w-0">
          <h2 id="add-to-project-title" className="text-cp-dialog-title font-bold tracking-tight">
            {step === "projects" ? "Add to project" : step === "new" ? "Create new project" : "Create a cookbook"}
          </h2>
          <p className="mt-cp-1 truncate text-cp-small text-ink-soft">{title ?? `${count} recipe${count === 1 ? "" : "s"}`}</p>
        </div>
      </div>
      <button type="button" className="icon-close-btn absolute right-3 top-3" aria-label="Close" onClick={close}>
        <XIcon size={ICON_SIZE.md} />
      </button>

      {step === "projects" && (
        <>
          <button type="button" className="project-choice project-choice--new" autoFocus={moved} onClick={() => goTo("new")}>
            <PlusIcon size={ICON_SIZE.md} />
            <span className="flex-1">Create new project</span>
            <ChevronRightIcon size={ICON_SIZE.md} />
          </button>
          <section aria-labelledby="add-to-yours" className="border-t border-line pt-cp-4">
            <h3 id="add-to-yours" className="mb-cp-2 text-cp-body font-bold">Existing projects</h3>
            {projects.length >= SEARCH_FROM && (
              <SearchField className="mb-cp-2" placeholder="Search projects" label="Search projects" value={query} onChange={setQuery} />
            )}
            <ul className="project-choices">
              {shown.map((project) => {
                const has = alreadyIn(project);
                const hasAll = has > 0 && has >= count;
                return (
                  <li key={project.id}>
                    <button
                      type="button"
                      className="project-choice"
                      disabled={hasAll}
                      aria-busy={busyId === project.id || undefined}
                      onClick={() => onChoose({ project })}
                    >
                      <span className="project-choice__art"><ProjectArt project={project} most={1} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{projectListTitle(project)}</span>
                        <span className="block truncate text-cp-small text-ink-soft">
                          {PROJECT_TYPE_NAMES[projectType(project)]} · {project.recipeCount} recipe{project.recipeCount === 1 ? "" : "s"}
                          {has > 0 && !hasAll && ` · ${has} already added`}
                        </span>
                      </span>
                      {hasAll ? (
                        <span className="project-choice__added">
                          <CheckIcon size={ICON_SIZE.sm} />
                          Already added
                        </span>
                      ) : (
                        <End busy={busyId === project.id} />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {shown.length === 0 && <p className="text-cp-small text-ink-soft">No projects match.</p>}
          </section>
        </>
      )}

      {step === "new" && (
        <div className="flex flex-col gap-cp-2">
          {PROJECT_TYPES.map(({ type, icon: Icon }) => (
            <button
              key={type}
              type="button"
              className="project-choice project-choice--new"
              aria-busy={busy === type || undefined}
              onClick={() => (type === "cookbook" && ownsStudio === false ? goTo("cookbook") : onChoose(type))}
            >
              <Icon size={ICON_SIZE.md} />
              <span className="flex-1">{PROJECT_TYPE_NAMES[type]}</span>
              <End busy={busy === type} />
            </button>
          ))}
        </div>
      )}

      {step === "cookbook" && (
        <>
          <p className="text-cp-body text-ink-soft">
            Cookbooks are free to preview. Studio, <PriceText>{`${STUDIO_PRICE_FALLBACKS.monthly}/month`}</PriceText>, lets you
            customize and download them.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            aria-busy={busy === "cookbook" || undefined}
            onClick={() => onChoose("cookbook")}
          >
            {busy === "cookbook" && <SpinnerIcon size={ICON_SIZE.md} />}
            Create cookbook
          </button>
        </>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
    </Dialog>
  );
}

function End({ busy }: { busy: boolean }): ReactNode {
  return busy ? <SpinnerIcon size={ICON_SIZE.md} /> : <ChevronRightIcon size={ICON_SIZE.md} className="flex-none text-ink-soft" />;
}
