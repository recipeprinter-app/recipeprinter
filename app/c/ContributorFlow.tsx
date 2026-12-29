"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Dialog } from "@/components/Dialog";
import { ImportPanel } from "@/components/ImportPanel";
import { ICON_SIZE, PlusIcon, SpinnerIcon, XIcon } from "@/components/icons";
import { LogoMark, Wordmark } from "@/components/Logo";
import { ContributedRecipeCard } from "@/app/c/ContributedRecipeCard";
import { GuestRecipeForm, GuestRecipeRow } from "@/app/c/GuestRecipeRow";
import { useGuestRecipes } from "@/app/c/useGuestRecipes";
import { track } from "@/lib/analytics";
import { rememberReferringCollection } from "@/lib/collectionReferral";
import {
  recipeFromSubmissionForm,
  submissionFormComplete,
  submissionFormFrom,
  type CollectionLink,
  type CollectionState,
  type SubmittedRecipe,
} from "@/lib/book/collection";
import { photosToSend, type GuestRecipe } from "@/lib/book/guestRecipes";
import type { GuestSource } from "@/lib/collectionRead";
import { collectionStatusFor, submitToCollection, type ContributorRefusal } from "@/lib/collections";
import type { ImportTab, QueueItem } from "@/types/recipe";

/**
 * `/c/{token}`: someone was sent a link to add recipes to a cookbook. One
 * card, as Amelia's mockup has it: their name, their recipes, each with an
 * optional memory or note, and Send. Recipes are added to the page, then sent: every
 * button and message says which of the two it is. No account, no paywall, no import count. The
 * organizer decides what goes in the book.
 *
 * Recipes come in through the app's own importer (ImportPanel in its `guest`
 * form: photo or PDF, link, a Paprika export, or typed out) and wait in a short
 * list to be sent. Each is checked in a dialog before it joins the list, and
 * edited in the same one. Reading uses the
 * parsers every import does, on a ticket the collection reserved, so it counts
 * against nobody's allowance. Each recipe is its own submission, sent one
 * after another with its own key, so pressing Send again after a dropped
 * connection sends only what didn't arrive.
 */

type Phase = "form" | "sending" | "done";
type LinkState = CollectionState | "not_found";

const NAME_KEY = "rp_collection_name";
const INCOMPLETE = "Add a recipe name and at least one ingredient or step.";

/** A refusal that says the link no longer takes recipes, as the page's state. */
function linkStateOf(refusal: ContributorRefusal | "ok" | undefined): LinkState | null {
  return refusal === "closed" || refusal === "paused" || refusal === "full" || refusal === "not_found" ? refusal : null;
}

export function ContributorFlow({
  token,
  link,
  preview,
}: {
  token: string;
  link: CollectionLink;
  /** The organizer's look at the page while they make it (CollectionEditor):
      nobody's visit, so nothing is counted, remembered or asked. */
  preview?: { coverStyle?: CSSProperties; state: CollectionState };
}) {
  const previewing = Boolean(preview);
  const [phase, setPhase] = useState<Phase>("form");
  const [answered, setLinkState] = useState<LinkState>(link.status === "open" ? "open" : "closed");
  // A preview shows the state being chosen, as it is chosen.
  const linkState = preview?.state ?? answered;
  const guest = useGuestRecipes({ token, onLinkState: setLinkState });
  const { recipes, draft } = guest;
  // The first recipe is added from the page; the next ones from the same
  // importer in a dialog, starting on whichever way in they used last. Each
  // opens in a dialog to be checked before it joins the list (Amelia, 2026-12-28).
  const [adding, setAdding] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [source, setSource] = useState<ImportTab>("image");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const [sent, setSent] = useState<SubmittedRecipe[]>([]);
  const nameInput = useRef<HTMLInputElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const open = linkState === "open";
  const owner = link.ownerName || "The organizer";
  const sending = phase === "sending";

  useEffect(() => {
    if (previewing) return;
    track("collection_viewed", { collectionId: link.collectionId, status: link.status });
    rememberReferringCollection(link.collectionId);
    try {
      setName(window.localStorage.getItem(NAME_KEY) ?? "");
    } catch {
      // No storage: they type it.
    }
  }, [link.collectionId, link.status, previewing]);

  // The public page knows only the organizer's switch. Whether it is paused or
  // full is the callable's to say; until it answers, it reads as open, and a
  // send is refused there anyway.
  useEffect(() => {
    if (previewing || link.status !== "open") return;
    let cancelled = false;
    collectionStatusFor(token).then(
      (state) => {
        if (!cancelled) setLinkState(state);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [token, link.status, previewing]);

  // The thank-you replaces the form; on a phone, bring its top into view.
  useEffect(() => {
    if (phase === "done") cardRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [phase]);

  /** Sends one. True when it is stored, or already was. */
  async function sendOne(recipe: GuestRecipe, note: string) {
    const photos = photosToSend(recipe);
    const fields = recipeFromSubmissionForm(recipe.form, recipe.read);
    const answer = await submitToCollection({
      token,
      submissionKey: recipe.submissionKey,
      recipe: fields,
      contributorName: name.trim(),
      note: note.trim(),
      photos,
      method: recipe.method,
    }).catch(() => null);
    if (answer?.status !== "ok") return answer?.status ?? "unavailable";
    track("collection_submitted", {
      collectionId: link.collectionId,
      method: recipe.method,
      photoCount: photos.length,
      edited: recipe.read ? JSON.stringify(submissionFormFrom(recipe.read)) !== JSON.stringify(recipe.form) : true,
    });
    setSent((all) => [...all, fields]);
    return "ok" as const;
  }

  async function send() {
    if (sending) return;
    setError(null);
    setRowError(null);
    setNameError(null);
    if (!name.trim()) {
      setNameError("Add your name so they know who it's from.");
      nameInput.current?.focus();
      return;
    }
    const unfinished = guest.incomplete();
    if (unfinished) {
      guest.edit(unfinished.id);
      setRowError({ id: unfinished.id, text: INCOMPLETE });
      return;
    }
    setPhase("sending");
    try {
      window.localStorage.setItem(NAME_KEY, name.trim());
    } catch {
      // Fine: they type it next time.
    }
    const batch = recipes;
    for (const [index, recipe] of batch.entries()) {
      const outcome = await sendOne(recipe, recipe.note);
      if (outcome === "ok") continue;
      // What went is out of the list; the rest stays to be sent again.
      batch.slice(0, index).forEach((done) => guest.remove(done.id));
      setPhase("form");
      const state = linkStateOf(outcome);
      if (state) {
        setLinkState(state);
        return;
      }
      if (outcome === "invalid") {
        guest.edit(recipe.id);
        setRowError({ id: recipe.id, text: "This one didn't send. Check its name, ingredients and steps." });
        return;
      }
      const went = index === 0 ? "" : `${index} of ${batch.length} recipes sent. `;
      setError(
        outcome === "rate_limited"
          ? `${went}Lots of recipes are coming in right now. Try again in a few minutes.`
          : `${went}${index === 0 ? "That" : "The rest"} didn't send. Check your connection and try again.`,
      );
      return;
    }
    setPhase("done");
  }

  function addAnother() {
    guest.clear();
    setSent([]);
    setError(null);
    setRowError(null);
    setPhase("form");
  }

  // So a Paprika recipe already on the list can't be picked twice.
  const added = useMemo<QueueItem[]>(
    () => recipes.map(({ id, form }) => ({ id, method: "text", source: "", status: "ready", title: form.title, addedAt: 0 })),
    [recipes],
  );

  const importPanel = (
    <ImportPanel
      items={added}
      guest={{ room: guest.room }}
      showAllModes
      initialMode={source}
      onModeChange={setSource}
      autoFocusUrl={false}
      submitLabel="Continue"
      onAddUrl={(url) => read({ kind: "url", url })}
      onAddText={(text) => read({ kind: "text", text })}
      onAddImageFiles={(files) => read({ kind: "files", files })}
      onAddReadyRecipes={async (items) => {
        setError(null);
        const landed = await guest.addReady(items);
        setAdding(false);
        return landed;
      }}
    />
  );

  /** What it finds takes the importer's place in the dialog. */
  function read(from: GuestSource) {
    setError(null);
    setRowError(null);
    void guest.add(from);
    setAdding(false);
  }

  function keepDraft() {
    if (!draft) return;
    if (draft.addingPhoto) {
      setRowError({ id: draft.id, text: "We're still adding your photo. Give it a moment." });
      return;
    }
    if (!submissionFormComplete(draft.form)) {
      setRowError({ id: draft.id, text: INCOMPLETE });
      return;
    }
    setRowError(null);
    guest.keep();
  }

  function leaveDraft() {
    setDiscarding(false);
    setRowError(null);
    guest.discard();
  }

  function closeDialog(): false | void {
    if (guest.unsaved) {
      setDiscarding(true);
      return false;
    }
    setAdding(false);
    leaveDraft();
  }

  // The print page around a preview has a main of its own.
  const Page = previewing ? "div" : "main";

  return (
    <Page className={`bg-card px-cp-4 text-ink ${previewing ? "py-cp-5 sm:bg-transparent" : "min-h-dvh py-cp-5 sm:bg-page sm:py-cp-7"}`}>
      <div
        ref={cardRef}
        // The whole screen on a phone, a card on anything bigger (Amelia, 2026-12-28).
        className="mx-auto w-full max-w-xl scroll-mt-cp-4 sm:rounded-2xl sm:border sm:border-line sm:bg-card sm:p-cp-6"
      >
        {phase === "done" && sent.length > 0 ? (
          <ThankYou
            name={name.trim()}
            owner={link.ownerName || "the organizer"}
            recipes={sent}
            collectionId={link.collectionId}
            onAddAnother={addAnother}
          />
        ) : (
          <>
            <header className={link.coverUrl ? "" : "text-center"}>
              {/* The cover sits beside who is asking and for what (Amelia,
                  2026-12-28), a third of the card at any width. */}
              <div className={link.coverUrl ? "flex items-center gap-cp-4" : ""}>
                {link.coverUrl ? (
                  <div className="aspect-[3/2] w-1/3 shrink-0 overflow-hidden rounded-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={link.coverUrl} alt="" className="h-full w-full object-cover" style={preview?.coverStyle} />
                  </div>
                ) : null}
                <div className="min-w-0">
                  <p className="text-balance text-cp-body text-ink-soft">
                    {!open
                      ? "Recipes for"
                      : link.ownerName.trim()
                        ? `${link.ownerName.trim()} invited you to contribute to`
                        : "You're invited to contribute to"}
                  </p>
                  <h1 className="mt-cp-1 break-words text-cp-h2-lg font-bold leading-tight">{link.title}</h1>
                </div>
              </div>
              {link.message ? <p className="mt-cp-3 whitespace-pre-line text-cp-body">{link.message}</p> : null}
            </header>
            <hr className="my-cp-5 border-line" />

            {!open ? (
              <div className="text-center">
                <NotTaking state={linkState} owner={owner} />
                {sent.length > 0 ? (
                  <p className="mt-cp-3">
                    {owner} did get {sent.length === 1 ? "1 recipe" : `${sent.length} recipes`} from you.
                  </p>
                ) : null}
                <div className="mt-cp-5">
                  <ExploreRecipePrinter collectionId={link.collectionId} />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-cp-5">
                <div>
                  <label className="field-label" htmlFor="collection-name">
                    Your name
                  </label>
                  <input
                    id="collection-name"
                    ref={nameInput}
                    className="field bg-card"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setNameError(null);
                    }}
                    maxLength={80}
                    autoComplete="name"
                    placeholder="Name"
                    disabled={sending}
                    aria-invalid={nameError ? true : undefined}
                  />
                  {nameError ? (
                    <p role="alert" className="field-error">
                      {nameError}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-cp-3">
                  <h2 className="field-label mb-0">
                    {recipes.length > 0 ? `Your recipes (${recipes.length})` : "Your recipe"}
                  </h2>
                  {recipes.length > 0 ? (
                    <ul>
                      {recipes.map((recipe) => (
                        <GuestRecipeRow
                          key={recipe.id}
                          recipe={recipe}
                          onEdit={() => guest.edit(recipe.id)}
                          onRemove={() => guest.remove(recipe.id)}
                          error={rowError?.id === recipe.id ? rowError.text : null}
                          disabled={sending}
                        />
                      ))}
                    </ul>
                  ) : (
                    importPanel
                  )}
                  {recipes.length > 0 && guest.room > 0 ? (
                    <button
                      type="button"
                      className="-mt-cp-2 inline-flex min-h-[44px] items-center gap-cp-2 self-start font-semibold text-brand-ink hover:underline"
                      disabled={sending}
                      onClick={() => setAdding(true)}
                    >
                      <PlusIcon size={ICON_SIZE.md} />
                      Add another recipe
                    </button>
                  ) : null}
                  {guest.message ? (
                    <p role="status" className="text-cp-body">
                      {guest.message}
                    </p>
                  ) : null}
                </div>

                {/* Nothing to send until there is a recipe. */}
                {recipes.length > 0 ? (
                  <div>
                    {error ? (
                      <p role="alert" className="field-error mb-cp-2 mt-0">
                        {error}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-primary min-h-[44px] w-full"
                      aria-busy={sending || undefined}
                      onClick={() => void send()}
                    >
                      {sending ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
                      {recipes.length > 1 ? `Send ${recipes.length} recipes` : "Send recipe"}
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </>
        )}
      </div>
      {phase !== "done" ? (
        // Under the card, not in it (Amelia, 2026-12-28).
        <div className="mx-auto mt-cp-5 flex w-full max-w-xl justify-center">
          <MadeWithRecipePrinter collectionId={link.collectionId} />
        </div>
      ) : null}
      {open && (adding || draft) ? (
        <Dialog
          onClose={closeDialog}
          labelledBy="guest-recipe-title"
          className="sheet-scrim"
          panelClassName="sheet sheet--md sheet--pins"
          portal
        >
          <div className="flex items-center justify-between gap-cp-3">
            <h2 id="guest-recipe-title" className="text-cp-dialog-title font-bold tracking-tight">
              {!draft ? "Add another recipe" : guest.editing ? "Edit recipe" : "Check your recipe"}
            </h2>
            <button
              type="button"
              className="icon-close-btn -mr-cp-2 shrink-0"
              onClick={() => closeDialog()}
              aria-label="Close"
            >
              <XIcon size={ICON_SIZE.md} />
            </button>
          </div>
          {draft ? (
            <>
              <GuestRecipeForm
                key={draft.id}
                recipe={draft}
                onChange={(changes) => {
                  guest.patch(changes);
                  setRowError(null);
                }}
                onAddPhoto={guest.addDishPhoto}
              />
              {draft.status === "ready" ? (
                <div className="sheet__footer">
                  {rowError?.id === draft.id ? (
                    <p role="alert" className="field-error mt-0">
                      {rowError.text}
                    </p>
                  ) : null}
                  <button type="button" className="btn btn-primary min-h-[44px] w-full" onClick={keepDraft}>
                    {guest.editing ? "Save changes" : "Add recipe"}
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            importPanel
          )}
        </Dialog>
      ) : null}
      <ConfirmDialog
        open={discarding}
        title={guest.editing ? "Discard your changes?" : "Leave this recipe out?"}
        description={
          guest.editing ? "This recipe will go back to how it was." : "You haven't added it to your recipes yet."
        }
        confirmLabel={guest.editing ? "Discard changes" : "Leave it out"}
        cancelLabel="Keep editing"
        onCancel={() => setDiscarding(false)}
        onConfirm={leaveDraft}
      />
    </Page>
  );
}

function ThankYou({
  name,
  owner,
  recipes,
  collectionId,
  onAddAnother,
}: {
  name: string;
  owner: string;
  recipes: SubmittedRecipe[];
  collectionId: string;
  onAddAnother: () => void;
}) {
  return (
    <div className="flex flex-col gap-cp-5">
      <div className="text-center">
        <span className="inline-flex text-[var(--cp-accent)]">
          <CheckCircleBig />
        </span>
        <h1 className="mt-cp-3 text-cp-h2 font-extrabold tracking-tight">Thanks, {name}</h1>
        <p className="mt-cp-1 text-cp-body">
          {recipes.length > 1 ? `Your ${recipes.length} recipes were` : "Your recipe was"} sent to {owner}.
        </p>
      </div>
      {recipes.length === 1 ? (
        <ContributedRecipeCard recipe={recipes[0]!} contributor={name} />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {recipes.map((recipe, index) => (
            <li key={index} className="px-cp-4 py-cp-3 font-bold">
              {recipe.title}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-secondary min-h-[52px] w-full" onClick={onAddAnother}>
        {recipes.length > 1 ? "Send more recipes" : "Send another recipe"}
      </button>
      <ExploreRecipePrinter collectionId={collectionId} />
    </div>
  );
}

/**
 * Why the link takes nothing new. A lapsed plan reads the same as closed: the
 * organizer's plan is theirs, not the contributor's business.
 */
function NotTaking({ state, owner }: { state: LinkState; owner: string }) {
  if (state === "full") {
    return (
      <>
        <p className="font-bold">This collection is full</p>
        <p className="mt-cp-1 text-ink-soft">{owner} has all the recipes this collection can take.</p>
      </>
    );
  }
  if (state === "not_found") {
    return (
      <>
        <p className="font-bold">This link isn&apos;t collecting recipes</p>
        <p className="mt-cp-1 text-ink-soft">Ask whoever sent it for the latest link.</p>
      </>
    );
  }
  return (
    <>
      <p className="font-bold">This collection is closed</p>
      <p className="mt-cp-1 text-ink-soft">{owner} isn&apos;t taking new recipes right now.</p>
    </>
  );
}

function CheckCircleBig() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8.2 12.3l2.6 2.6 5-5.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Whose form this is, on every form people are sent (Amelia, 2026-12-28).
    A new tab, so looking doesn't lose a half-written recipe. */
function MadeWithRecipePrinter({ collectionId }: { collectionId: string }) {
  return (
    <Link
      href="/"
      target="_blank"
      rel="noopener"
      className="inline-flex items-center gap-cp-2 text-left leading-tight text-ink touch:-my-cp-1 touch:min-h-[44px]"
      onClick={() => {
        // No collection yet: the organizer is looking at their own preview.
        if (collectionId) track("collection_start_own_clicked", { collectionId, target: "print" });
      }}
    >
      <LogoMark size={32} rounded={0} />
      <span>
        <span className="block text-cp-caption text-ink-soft">Made with</span>
        <Wordmark className="text-cp-small" />
      </span>
    </Link>
  );
}

/**
 * The way out for a contributor, as the mockup has it: what RecipePrinter is,
 * and a link to it. Starting a collection of their own sits beside it, for
 * the ones who came here planning a book.
 */
function ExploreRecipePrinter({ collectionId }: { collectionId: string }) {
  return (
    <div className="border-t border-line pt-cp-5 text-left">
      <p className="font-bold">Want to print your own recipes?</p>
      <p className="mt-cp-2 text-cp-body">
        RecipePrinter turns your favorite recipes into printable recipe cards and custom cookbooks.
      </p>
      <div className="mt-cp-3 flex flex-wrap gap-x-cp-5 gap-y-cp-2 text-cp-body">
        <Link
          href="/"
          className="font-semibold text-ink-soft hover:text-ink"
          onClick={() => track("collection_start_own_clicked", { collectionId, target: "print" })}
        >
          Explore RecipePrinter →
        </Link>
        <Link
          href="/?make=cookbook"
          className="font-semibold text-ink-soft hover:text-ink"
          onClick={() => track("collection_start_own_clicked", { collectionId, target: "collection" })}
        >
          Start your own collection →
        </Link>
      </div>
    </div>
  );
}
