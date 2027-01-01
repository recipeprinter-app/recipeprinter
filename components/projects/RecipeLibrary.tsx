"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { IconButton } from "@/components/Controls";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { PriceText } from "@/components/PriceText";
import { RecipeSourceList } from "@/components/import/RecipeSourceList";
import { BookIcon, ICON_SIZE, MoreHorizontalIcon, PrintIcon, SpinnerIcon, TrashIcon } from "@/components/icons";
import { withRecipeCount } from "@/lib/importSelection";
import { visibleLibraryRows, type LibraryRow } from "@/lib/recipeLibrary";
import { STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";

/**
 * Every recipe we keep for a cook, signed in or out, in the same photo list the
 * Add dialog's picker uses (Amelia, 2027-01-01: one list, not two). Tick some
 * to start a cookbook or recipe cards from separate copies (lib/recipeLibrary),
 * or delete them. One that is also in a project stays in the project.
 */
export function RecipeLibrary({
  rows,
  loading,
  loadingMore = false,
  error,
  signedIn,
  ownsStudio,
  chooseAll = false,
  onRetry,
  onSignIn,
  onStart,
  onDelete,
}: {
  rows: LibraryRow[];
  loading: boolean;
  /** The rest of the projects are still being read. */
  loadingMore?: boolean;
  error: string | null;
  signedIn: boolean;
  /** On Studio, so there is no price to say. Null while it isn't known. */
  ownsStudio: boolean | null;
  /** Opens with every recipe ticked: "Create a cookbook" on the home page. */
  chooseAll?: boolean;
  onRetry: () => void;
  onSignIn: () => void;
  /** Answers false when nothing was started, which `error` then explains. */
  onStart: (chosen: LibraryRow[], cookbook: boolean) => Promise<boolean>;
  onDelete: (rows: LibraryRow[]) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  /** The ticked rows. "all" is every one of them, those still loading too. */
  const [selected, setSelected] = useState<Set<string> | "all">(() => (chooseAll ? "all" : new Set()));
  const [pendingDelete, setPendingDelete] = useState<LibraryRow[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** A press on Create or Print, until the page goes. */
  const [starting, setStarting] = useState<"cookbook" | "cards" | null>(null);
  const begunRef = useRef(false);

  const visible = useMemo(() => visibleLibraryRows(rows, query), [rows, query]);
  const summaries = useMemo(
    () =>
      visible.map((row) => ({ id: row.key, queueId: row.key, title: row.title, imageURL: row.image, searchText: row.searchText })),
    [visible],
  );
  const chosen = useMemo(
    () => visibleLibraryRows(rows, "").filter((row) => selected === "all" || selected.has(row.key)),
    [rows, selected],
  );
  const chosenKeys = useMemo(() => new Set(chosen.map((row) => row.key)), [chosen]);
  const allVisibleChosen = visible.length > 0 && visible.every((row) => chosenKeys.has(row.key));

  // Every recipe was asked for, so a press waits for the ones still loading
  // rather than leave them out. If they can't be read, the page says so.
  const waitingForRest = selected === "all" && loadingMore;
  useEffect(() => {
    if (!starting || begunRef.current || waitingForRest) return;
    if (chosen.length === 0) return setStarting(null);
    begunRef.current = true;
    void onStart(chosen, starting === "cookbook").then((started) => {
      if (started) return;
      begunRef.current = false;
      setStarting(null);
    });
  }, [starting, waitingForRest, chosen, onStart]);

  function toggle(key: string) {
    const next = new Set(chosenKeys);
    if (!next.delete(key)) next.add(key);
    setSelected(next);
  }

  function toggleAllVisible() {
    if (!query.trim()) return setSelected(allVisibleChosen ? new Set() : "all");
    const next = new Set(chosenKeys);
    visible.forEach((row) => (allVisibleChosen ? next.delete(row.key) : next.add(row.key)));
    setSelected(next);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDelete(pendingDelete);
      const next = new Set(chosenKeys);
      pendingDelete.forEach((row) => next.delete(row.key));
      setSelected(next);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const deleteInProjects = (pendingDelete ?? []).filter((row) => row.projects.length > 0);

  if (loading) {
    return (
      <div className="recipe-loading-state min-h-48">
        <SpinnerIcon size={ICON_SIZE.lg} />
        <span>Loading your recipes…</span>
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <EmptyState
        title="We couldn’t load your recipes"
        description={error}
        action={<button type="button" className="btn btn-secondary" onClick={onRetry}>Try again</button>}
      />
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

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<BookIcon size={28} />}
        title="No recipes yet"
        description="Every recipe you import shows up here, so you can use it again anytime."
        action={signedIn ? undefined : <p className="text-cp-body text-ink-soft">{signIn} to see the ones in your account.</p>}
      />
    );
  }

  return (
    <div>
      <p className="-mt-cp-3 mb-cp-4 text-cp-body text-ink-soft sm:-mt-cp-4">
        {/* How many, once they have loaded. */}
        {rows.length > 0 ? `${rows.length} ${rows.length === 1 ? "recipe" : "recipes"} saved ` : "Saved "}
        {signedIn ? "to your account, ready to use again." : <>in this browser, ready to use again. {signIn} to save them to your account.</>}
      </p>
      <RecipeSourceList
        page
        heading="Your recipes"
        summaries={summaries}
        showMeta={false}
        addedIds={NONE}
        selectedIds={chosenKeys}
        allSelectableSelected={allVisibleChosen}
        onToggle={(row) => toggle(row.queueId)}
        onToggleAll={toggleAllVisible}
        onCommit={() => undefined}
        commitLabel=""
        hideCommit
        queryText={query}
        onQueryChange={setQuery}
        searchId="your-recipes-search"
        searchLabel="Search your recipes"
        fallbackIcon={BookIcon}
        footer={
          loadingMore && (
            <div className="recipe-loading-state">
              <SpinnerIcon size={ICON_SIZE.md} />
              <span>Loading more recipes…</span>
            </div>
          )
        }
      />

      {error && (
        <p className="field-error mt-cp-4" role="alert">
          {error}
        </p>
      )}

      {chosen.length > 0 && (
        <div className="recipe-library__bar sm:mt-cp-4">
          <p className="text-cp-small text-ink-soft">
            {ownsStudio === false && (
              <>
                Cookbooks are free to preview. Studio, <PriceText>{`${STUDIO_PRICE_FALLBACKS.monthly}/month`}</PriceText>, lets you
                customize and download them.
              </>
            )}
          </p>
          <div className="recipe-library__actions">
            <SelectionOverflow onDelete={() => setPendingDelete(chosen)} />
            <button
              type="button"
              className="btn btn-secondary"
              aria-busy={starting === "cards" || undefined}
              onClick={() => setStarting((current) => current ?? "cards")}
            >
              {starting === "cards" ? <SpinnerIcon size={ICON_SIZE.md} /> : <PrintIcon size={ICON_SIZE.md} />}
              Print
            </button>
            <button
              type="button"
              className="recipe-library__create btn btn-primary"
              aria-busy={starting === "cookbook" || undefined}
              onClick={() => setStarting((current) => current ?? "cookbook")}
            >
              {starting === "cookbook" && <SpinnerIcon size={ICON_SIZE.md} />}
              <span className="sm:hidden">{`Create cookbook (${chosen.length})`}</span>
              <span className="max-sm:hidden">{`Create cookbook with ${chosen.length} recipe${chosen.length === 1 ? "" : "s"}`}</span>
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.length === 1 ? `Delete “${pendingDelete[0].title}”?` : `${withRecipeCount("Delete", pendingDelete?.length ?? 0)}?`
        }
        description={
          deleteInProjects.length === 0
            ? `${pendingDelete?.length === 1 ? "It" : "They"}’ll be permanently removed from your recipes.`
            : deleteInProjects.length === 1 && pendingDelete?.length === 1
              ? `It’s removed from your recipes. It stays in ${deleteInProjects[0].projects.map((ref) => ref.title).join(" and ")}, where you can edit or remove it.`
              : "They’re removed from your recipes. Any that are in a project stay there, where you can edit or remove them."
        }
        confirmLabel="Delete"
        confirmIcon={<TrashIcon size={ICON_SIZE.md} />}
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

const NONE = new Set<string>();

/** The selection's less common actions, behind a "⋯": Delete. */
function SelectionOverflow({ onDelete }: { onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      <IconButton
        ref={anchorRef}
        aria-label="More actions"
        title="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        selected={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <MoreHorizontalIcon size={ICON_SIZE.md} />
      </IconButton>
      {open && (
        <AnchoredMenu anchorRef={anchorRef} onClose={() => setOpen(false)} label="More actions">
          <button
            type="button"
            role="menuitem"
            className="cp-menu__item cp-menu__item--danger"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <TrashIcon size={ICON_SIZE.md} />
            Delete
          </button>
        </AnchoredMenu>
      )}
    </>
  );
}
