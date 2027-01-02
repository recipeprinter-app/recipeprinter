"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { IconButton } from "@/components/Controls";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { PriceText } from "@/components/PriceText";
import { CheckIcon, ICON_SIZE, MoreHorizontalIcon, PlusIcon, PrintIcon, RecipeIcon, SpinnerIcon, TrashIcon } from "@/components/icons";
import { selectionCount, withRecipeCount } from "@/lib/importSelection";
import { loadOnDemand } from "@/lib/loadOnDemand";
import { recipeDetail, rowIds, type StartTarget } from "@/lib/myRecipes";
import { visibleLibraryRows, type LibraryRow } from "@/lib/recipeLibrary";
import { STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";
import type { PrintProjectSummary } from "@/types/recipe";

const AddToProjectDialog = loadOnDemand(() => import("@/components/projects/AddToProjectDialog").then((m) => m.AddToProjectDialog));
const RecipePreviewDialog = loadOnDemand(() => import("@/components/projects/RecipePreviewDialog").then((m) => m.RecipePreviewDialog));

/** Rows drawn at a time. More join as the end of the list comes near, so a
    thousand recipes open as fast as ten. */
const DRAWN_AT_ONCE = 60;

type Ids = readonly string[];
const among = (ids: Ids) => {
  const wanted = new Set(ids);
  return (row: LibraryRow) => rowIds(row).some((id) => wanted.has(id));
};

/**
 * Every recipe we keep for a cook, signed in or out, on My recipes: read one,
 * print it, add it to a project, or delete it; or Select to do that to several.
 * A project gets separate copies (lib/recipeLibrary), and a deleted recipe
 * stays in any project it is in.
 */
export function RecipeLibrary({
  rows,
  query,
  loading,
  loadingMore = false,
  printsKnown = true,
  error,
  signedIn,
  ownsStudio,
  projects,
  chooseAll = false,
  onRetry,
  onSignIn,
  onStart,
  onDelete,
}: {
  rows: LibraryRow[];
  /** The page's search. */
  query: string;
  loading: boolean;
  /** The rest of the projects are still being read. */
  loadingMore?: boolean;
  /** Whether it's known which recipes have a saved print to reopen. */
  printsKnown?: boolean;
  error: string | null;
  signedIn: boolean;
  /** On Studio, so there is no price to say. Null while it isn't known. */
  ownsStudio: boolean | null;
  /** The projects recipes can be added to. */
  projects: readonly PrintProjectSummary[];
  /** Opens with every recipe ticked: "Create a cookbook" on the home page. */
  chooseAll?: boolean;
  onRetry: () => void;
  onSignIn: () => void;
  /** Answers false when nothing was started, which `error` then explains. */
  onStart: (chosen: LibraryRow[], target: StartTarget) => Promise<boolean>;
  onDelete: (rows: LibraryRow[]) => Promise<void>;
}) {
  const [selecting, setSelecting] = useState(chooseAll);
  /** The ticked recipes, by every name each goes by (`rowIds`). "all" is every one of them, those still loading too. */
  const [selected, setSelected] = useState<ReadonlySet<string> | "all">(() => (chooseAll ? "all" : new Set()));
  const [reading, setReading] = useState<Ids | null>(null);
  /** What Add to project is open for. */
  const [adding, setAdding] = useState<Ids | "chosen" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Ids | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** A press that leaves the page, until it goes. */
  const [starting, setStarting] = useState<{ what: Ids | "chosen"; target: StartTarget } | null>(null);
  const begunRef = useRef(false);

  const all = useMemo(() => visibleLibraryRows(rows, ""), [rows]);
  const visible = useMemo(() => visibleLibraryRows(rows, query), [rows, query]);
  const projectIds = useMemo(() => new Set(projects.map((project) => project.id)), [projects]);
  const isChosen = (row: LibraryRow) => selected === "all" || rowIds(row).some((id) => selected.has(id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chosen = useMemo(() => all.filter(isChosen), [all, selected]);
  const allVisibleChosen = visible.length > 0 && visible.every(isChosen);
  const hiddenChosen = query.trim() ? chosen.length - visible.filter(isChosen).length : 0;

  // Every recipe was asked for, so a press waits for the ones still loading
  // rather than leave them out; and one that has a saved print waits to find it.
  // If they can't be read, the page says so.
  const waiting =
    starting !== null &&
    (starting.what === "chosen" ? selected === "all" && loadingMore : starting.target === "print" && !printsKnown);
  useEffect(() => {
    if (!starting || begunRef.current || waiting) return;
    const what = starting.what === "chosen" ? chosen : all.filter(among(starting.what));
    if (what.length === 0) return setStarting(null);
    begunRef.current = true;
    void onStart(what, starting.target).then((started) => {
      if (started) return;
      begunRef.current = false;
      setStarting(null);
    });
  }, [starting, waiting, chosen, all, onStart]);
  const start = (what: Ids | "chosen", target: StartTarget) => setStarting((current) => current ?? { what, target });
  const printing = (row: LibraryRow) => starting?.target === "print" && starting.what !== "chosen" && among(starting.what)(row);

  // A recipe that is also in a project is remembered as deleted, so a delete
  // waits until every project has been read.
  const toDelete = useMemo(() => (pendingDelete ? all.filter(among(pendingDelete)) : []), [all, pendingDelete]);
  const deletingRef = useRef(false);
  useEffect(() => {
    if (!deleting || loadingMore || deletingRef.current) return;
    deletingRef.current = true;
    void onDelete(toDelete).finally(() => {
      deletingRef.current = false;
      const gone = new Set(toDelete.flatMap(rowIds));
      setSelected((current) => (current === "all" ? current : new Set([...current].filter((id) => !gone.has(id)))));
      setDeleting(false);
      setPendingDelete(null);
    });
  }, [deleting, loadingMore, toDelete, onDelete]);

  function setChosen(which: LibraryRow[], on: boolean) {
    const next = new Set(chosen.flatMap(rowIds));
    which.flatMap(rowIds).forEach((id) => (on ? next.add(id) : next.delete(id)));
    setSelected(next);
  }
  function toggleAllVisible() {
    if (!query.trim()) return setSelected(allVisibleChosen ? new Set() : "all");
    setChosen(visible, !allVisibleChosen);
  }
  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  const { drawn, end } = useDrawn(visible, query);
  const read = reading ? all.find(among(reading)) : undefined;
  const addingRows = adding === "chosen" ? chosen : adding ? all.filter(among(adding)) : [];
  const inProjects = toDelete.filter((row) => row.projects.length > 0);

  if (loading) {
    return (
      <section aria-label="Recipes" className="recipe-loading-state min-h-48">
        <SpinnerIcon size={ICON_SIZE.lg} />
        <span>Loading your recipes…</span>
      </section>
    );
  }

  const signIn = (
    <button
      type="button"
      className="border-0 bg-transparent p-0 font-semibold text-ink underline underline-offset-2 touch:-my-3 touch:py-3"
      onClick={onSignIn}
    >
      Sign in
    </button>
  );

  return (
    <section aria-labelledby="recipes-heading">
      <div className="library-head">
        <h2 id="recipes-heading" className="library-head__title">
          Recipes{" "}
          {all.length > 0 && <span className="library-head__count">{(query.trim() ? visible : all).length.toLocaleString()}</span>}
        </h2>
        {visible.length > 0 &&
          (selecting ? (
            <div className="flex items-center gap-cp-2">
              <button type="button" className="btn-ghost btn-compact" onClick={toggleAllVisible}>
                {allVisibleChosen ? "Clear selection" : "Select all"}
              </button>
              <button type="button" className="btn btn-secondary btn-compact" onClick={stopSelecting}>
                Done
              </button>
            </div>
          ) : (
            <button type="button" className="btn-ghost btn-compact" onClick={() => setSelecting(true)}>
              Select
            </button>
          ))}
      </div>

      {!signedIn && all.length > 0 && (
        <p className="mb-cp-2 text-cp-small text-ink-soft">Saved in this browser. {signIn} to save them to your account.</p>
      )}

      {error && (
        <div className="mb-cp-3 flex flex-wrap items-center gap-cp-3">
          <p className="field-error" role="alert">{error}</p>
          <button type="button" className="btn btn-secondary btn-compact" onClick={onRetry}>Try again</button>
        </div>
      )}

      {visible.length === 0 ? (
        all.length > 0 && !loadingMore ? (
          <p className="text-cp-small text-ink-soft">No recipes match.</p>
        ) : (
          !loadingMore && !error && (
            <EmptyState
              icon={<RecipeIcon size={28} />}
              title="No recipes yet"
              description="Recipes you import are kept here, ready to print again."
              action={signedIn ? undefined : <p className="text-cp-body text-ink-soft">{signIn} to see the ones in your account.</p>}
            />
          )
        )
      ) : (
        <ul className="recipe-rows">
          {drawn.map((row) => (
            <li key={row.key} className="recipe-row">
              <RowPhoto url={row.image} ticked={selecting ? isChosen(row) : null} />
              <div className="recipe-row__text">
                {selecting ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChosen(row)}
                    className="recipe-row__title"
                    onClick={() => setChosen([row], !isChosen(row))}
                  >
                    {row.title}
                  </button>
                ) : (
                  <button type="button" aria-haspopup="dialog" className="recipe-row__title" onClick={() => setReading(rowIds(row))}>
                    {row.title}
                  </button>
                )}
                <p className="recipe-row__detail">{recipeDetail(row)}</p>
              </div>
              {!selecting && (
                <div className="recipe-row__actions">
                  <button
                    type="button"
                    className="btn-ghost btn-compact"
                    aria-label={`Print ${row.title}`}
                    aria-busy={printing(row) || undefined}
                    onClick={() => start(rowIds(row), "print")}
                  >
                    {printing(row) ? <SpinnerIcon size={ICON_SIZE.md} /> : <PrintIcon size={ICON_SIZE.md} className="max-sm:hidden" />}
                    Print
                  </button>
                  <MoreActions
                    className="icon-button--bare"
                    label={`More actions for ${row.title}`}
                    actions={[
                      { label: "Add to project", icon: PlusIcon, run: () => setAdding(rowIds(row)) },
                      { label: "Delete", icon: TrashIcon, danger: true, run: () => setPendingDelete(rowIds(row)) },
                    ]}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {end}
      {loadingMore && (
        <div className="recipe-loading-state">
          <SpinnerIcon size={ICON_SIZE.md} />
          <span>Loading more recipes…</span>
        </div>
      )}

      {selecting && chosen.length > 0 && (
        <div className="recipe-library__bar sm:mt-cp-4">
          <p className="text-cp-small text-ink-soft">
            <span role="status" className="font-semibold text-ink">{selectionCount(chosen.length, hiddenChosen)}</span>
            {chooseAll && ownsStudio === false && (
              <span className="block">
                Cookbooks are free to preview. Studio, <PriceText>{`${STUDIO_PRICE_FALLBACKS.monthly}/month`}</PriceText>, lets you
                customize and download them.
              </span>
            )}
          </p>
          <div className="recipe-library__actions">
            <MoreActions
              label="More actions"
              actions={[
                ...(chooseAll ? [{ label: "Add to project", icon: PlusIcon, run: () => setAdding("chosen") }] : []),
                { label: "Delete", icon: TrashIcon, danger: true, run: () => setPendingDelete(chosen.flatMap(rowIds)) },
              ]}
            />
            <button
              type="button"
              className="btn btn-secondary"
              aria-busy={(starting?.what === "chosen" && starting.target === "print") || undefined}
              onClick={() => start("chosen", "print")}
            >
              {starting?.what === "chosen" && starting.target === "print" ? <SpinnerIcon size={ICON_SIZE.md} /> : <PrintIcon size={ICON_SIZE.md} />}
              Print
            </button>
            {/* Sent here to make a cookbook: that is the button, not one more choice. */}
            {chooseAll ? (
              <button
                type="button"
                className="recipe-library__create btn btn-primary"
                aria-busy={starting?.target === "cookbook" || undefined}
                onClick={() => start("chosen", "cookbook")}
              >
                {starting?.target === "cookbook" && <SpinnerIcon size={ICON_SIZE.md} />}
                <span className="sm:hidden">{`Create cookbook (${chosen.length})`}</span>
                <span className="max-sm:hidden">{`Create cookbook with ${chosen.length} recipe${chosen.length === 1 ? "" : "s"}`}</span>
              </button>
            ) : (
              <button type="button" className="recipe-library__create btn btn-primary" onClick={() => setAdding("chosen")}>
                <PlusIcon size={ICON_SIZE.md} />
                Add to project
              </button>
            )}
          </div>
        </div>
      )}

      {read && (
        <RecipePreviewDialog
          row={read}
          projects={read.projects.filter((ref) => projectIds.has(ref.id))}
          printing={printing(read)}
          error={error}
          onClose={() => setReading(null)}
          onPrint={() => start(rowIds(read), "print")}
          onAdd={() => {
            setReading(null);
            setAdding(rowIds(read));
          }}
        />
      )}

      <AddToProjectDialog
        open={adding !== null && addingRows.length > 0}
        count={addingRows.length}
        title={addingRows.length === 1 ? addingRows[0]!.title : undefined}
        projects={projects}
        ownsStudio={ownsStudio}
        busy={adding && starting ? starting.target : null}
        error={error}
        onClose={() => setAdding(null)}
        onChoose={(target) => adding && start(adding, target)}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={toDelete.length === 1 ? `Delete “${toDelete[0]!.title}”?` : `${withRecipeCount("Delete", toDelete.length)}?`}
        description={
          inProjects.length === 0
            ? `${toDelete.length === 1 ? "It" : "They"}’ll be permanently removed from your recipes.`
            : toDelete.length === 1
              ? inProjects[0]!.projects.every((ref) => !projectIds.has(ref.id))
                ? "It’s removed from your recipes. The print you saved of it moves to your projects."
                : `It’s removed from your recipes. It stays in ${inProjects[0]!.projects.map((ref) => ref.title).join(" and ")}, where you can edit or remove it.`
              : "They’re removed from your recipes. Any that are in a project stay there, where you can edit or remove them."
        }
        confirmLabel="Delete"
        confirmIcon={<TrashIcon size={ICON_SIZE.md} />}
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => setDeleting(true)}
      />
    </section>
  );
}

/** The rows to draw so far, and what goes under them to ask for more. */
function useDrawn(rows: LibraryRow[], query: string) {
  const [shown, setShown] = useState({ query, count: DRAWN_AT_ONCE });
  const count = shown.query === query ? shown.count : DRAWN_AT_ONCE;
  const more = rows.length > count;
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = endRef.current;
    if (!more || !at) return;
    const addMore = () => setShown({ query, count: count + DRAWN_AT_ONCE });
    if (typeof IntersectionObserver === "undefined") return addMore();
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && addMore(), { rootMargin: "1200px" });
    observer.observe(at);
    return () => observer.disconnect();
  }, [more, count, query]);
  return { drawn: more ? rows.slice(0, count) : rows, end: more ? <div ref={endRef} aria-hidden className="h-px" /> : null };
}

function RowPhoto({ url, ticked }: { url?: string; ticked: boolean | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span aria-hidden className="recipe-row__photo">
      {url && !url.startsWith("blob:") && failed !== url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(url)} />
      ) : (
        <RecipeIcon size={ICON_SIZE.lg} />
      )}
      {ticked !== null && (
        <span className={`recipe-row__tick${ticked ? " is-ticked" : ""}`}>{ticked && <CheckIcon size={ICON_SIZE.sm} />}</span>
      )}
    </span>
  );
}

export interface MenuAction {
  label: string;
  icon: typeof TrashIcon;
  danger?: boolean;
  run: () => void;
}

/** Less common actions, behind a "⋯". */
export function MoreActions({ label, actions, className }: { label: string; actions: MenuAction[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      <IconButton
        ref={anchorRef}
        className={className}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        selected={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <MoreHorizontalIcon size={ICON_SIZE.md} />
      </IconButton>
      {open && (
        <AnchoredMenu anchorRef={anchorRef} onClose={() => setOpen(false)} label={label} align="end">
          {actions.map(({ label: name, icon: Icon, danger, run }) => (
            <button
              key={name}
              type="button"
              role="menuitem"
              className={`cp-menu__item${danger ? " cp-menu__item--danger" : ""}`}
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              <Icon size={ICON_SIZE.md} />
              {name}
            </button>
          ))}
        </AnchoredMenu>
      )}
    </>
  );
}
