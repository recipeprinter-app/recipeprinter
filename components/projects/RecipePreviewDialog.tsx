"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { RichText } from "@/components/RichText";
import { ExternalIcon, ICON_SIZE, PlusIcon, PrintIcon, SpinnerIcon, XIcon } from "@/components/icons";
import { ingredientText } from "@/lib/recipeCardLayout";
import type { LibraryRow } from "@/lib/recipeLibrary";
import { recipeLabel } from "@/lib/recipeHeadings";
import { recipeTime } from "@/lib/time";

/** A saved recipe, to read: everything it says, as it was kept. */
export function RecipePreviewDialog({
  row,
  projects,
  printing,
  error,
  onClose,
  onPrint,
  onAdd,
}: {
  row: LibraryRow;
  /** The listed projects it is in. */
  projects: LibraryRow["projects"];
  printing: boolean;
  error?: string | null;
  onClose: () => void;
  onPrint: () => void;
  onAdd: () => void;
}) {
  const { recipe } = row;
  const [photoFailed, setPhotoFailed] = useState(false);
  const servings = recipe.servings ?? recipe.yield;
  const facts = [
    recipeTime(recipe),
    servings && `${recipeLabel(recipe, "servings")} ${servings}`,
    recipe.ovenTemp && `${recipeLabel(recipe, "oven")} ${recipe.ovenTemp}`,
    recipe.contributor && `${recipeLabel(recipe, "contributor")} ${recipe.contributor}`,
    recipe.contributedBy && `${recipeLabel(recipe, "contributedBy")} ${recipe.contributedBy}`,
  ].filter(Boolean);
  const page = recipe.sourceUrl ?? row.item.originalUrl;
  const words = [recipe.description, recipe.note].filter((text): text is string => Boolean(text?.trim()));
  return (
    <Dialog
      onClose={onClose}
      dismissOnBackdropClick
      labelledBy="recipe-preview-title"
      className="sheet-scrim"
      panelClassName="sheet sheet--lg"
      portal
    >
      <div className="flex items-start gap-cp-4 pr-10">
        {row.image && !photoFailed && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={row.image}
            alt=""
            referrerPolicy="no-referrer"
            className="h-20 w-20 flex-shrink-0 rounded-xl object-cover sm:h-28 sm:w-28"
            onError={() => setPhotoFailed(true)}
          />
        )}
        <div className="min-w-0">
          <h2 id="recipe-preview-title" className="text-cp-dialog-title font-bold tracking-tight [overflow-wrap:anywhere]">
            {row.title}
          </h2>
          {facts.length > 0 && <p className="mt-cp-1 text-cp-small text-ink-soft">{facts.join(" · ")}</p>}
          {row.sourceHost && page && (
            <a
              href={page}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-cp-1 inline-flex items-center gap-cp-1 text-cp-small text-ink-soft underline underline-offset-2 touch:py-3"
            >
              {row.sourceHost}
              <ExternalIcon size={ICON_SIZE.sm} />
            </a>
          )}
          {projects.length > 0 && (
            <div className="mt-cp-1 flex flex-wrap gap-x-cp-3 text-cp-small text-ink-soft">
              <span className="touch:py-3">In</span>
              {projects.map(({ id, title }) => (
                <Link
                  key={id}
                  href={`/print?project=${encodeURIComponent(id)}`}
                  prefetch={false}
                  className="underline underline-offset-2 [overflow-wrap:anywhere] touch:py-3"
                >
                  {title}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      <button type="button" className="icon-close-btn absolute right-3 top-3" aria-label="Close" onClick={onClose}>
        <XIcon size={ICON_SIZE.md} />
      </button>
      {words.map((text) => (
        <p key={text} className="whitespace-pre-line text-cp-body text-ink-soft"><RichText text={text} /></p>
      ))}
      <div className="grid gap-cp-5 text-cp-body sm:grid-cols-[2fr_3fr]">
        {recipe.ingredients?.length > 0 && (
          <section aria-labelledby="recipe-preview-ingredients">
            <h3 id="recipe-preview-ingredients" className="field-label">Ingredients</h3>
            <ul className="flex flex-col gap-cp-1">
              {recipe.ingredients.map((line, at) => (
                <Fragment key={at}>
                  {line.section && line.section !== recipe.ingredients[at - 1]?.section && (
                    <li className="mt-cp-2 font-bold">{line.section}</li>
                  )}
                  <li><RichText text={ingredientText(line)} /></li>
                </Fragment>
              ))}
            </ul>
          </section>
        )}
        {recipe.instructions?.length > 0 && (
          <section aria-labelledby="recipe-preview-steps">
            <h3 id="recipe-preview-steps" className="field-label">Steps</h3>
            <ol className="flex flex-col gap-cp-2">
              {recipe.instructions.map((step, at) => (
                <Fragment key={at}>
                  {step.section && step.section !== recipe.instructions[at - 1]?.section && (
                    <li className="mt-cp-2 font-bold">{step.section}</li>
                  )}
                  <li className="whitespace-pre-line"><RichText text={step.text} /></li>
                </Fragment>
              ))}
            </ol>
          </section>
        )}
      </div>
      <div className="sheet__footer sm:flex-row sm:justify-end">
        {error && <p className="field-error sm:mr-auto" role="alert">{error}</p>}
        <button type="button" className="btn btn-secondary" onClick={onAdd}>
          <PlusIcon size={ICON_SIZE.md} />
          Add to project
        </button>
        <button type="button" className="btn btn-primary" aria-busy={printing || undefined} onClick={onPrint}>
          {printing ? <SpinnerIcon size={ICON_SIZE.md} /> : <PrintIcon size={ICON_SIZE.md} />}
          Print
        </button>
      </div>
    </Dialog>
  );
}
