"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ImportPanel } from "@/components/ImportPanel";
import { PHOTO_ASPECT } from "@/components/PhotoField";
import { ArrowRightIcon, ICON_SIZE, PlusIcon, SpinnerIcon } from "@/components/icons";
import { LogoMark, Wordmark } from "@/components/Logo";
import { ContributorDialog } from "@/app/c/ContributorDialog";
import { GuestRecipeDialog, INCOMPLETE } from "@/app/c/GuestRecipeDialog";
import { GuestRecipeRow } from "@/app/c/GuestRecipeRow";
import { useGuestRecipes } from "@/app/c/useGuestRecipes";
import { track } from "@/lib/analytics";
import { rememberReferringCollection } from "@/lib/collectionReferral";
import {
  recipeCounts,
  recipeFromSubmissionForm,
  submissionFormFrom,
  type CollectionLink,
  type CollectionState,
  type SubmittedRecipe,
} from "@/lib/book/collection";
import { photosToSend, type GuestRecipe } from "@/lib/book/guestRecipes";
import { croppedPhoto, type GuestSource } from "@/lib/collectionRead";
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
 * list to be sent, each a compact card that opens to show what we gathered and
 * correct it. Reading uses the
 * parsers every import does, on a ticket the collection reserved, so it counts
 * against nobody's allowance. Each recipe is its own submission, sent one
 * after another with its own key, so pressing Send again after a dropped
 * connection sends only what didn't arrive.
 */

type Phase = "form" | "sending" | "done";
type LinkState = CollectionState | "not_found";

const NAME_KEY = "rp_collection_name";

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
  const guest = useGuestRecipes({
    token,
    draftId: previewing ? null : link.collectionId,
    onLinkState: setLinkState,
    onReadFailed: (method, reason) => track("collection_read_failed", { collectionId: link.collectionId, method, reason }),
  });
  const { recipes } = guest;
  // The first recipe is added from the page; the next ones from the same
  // importer in a dialog, starting on whichever way in they used last (Amelia,
  // 2026-12-28).
  const [adding, setAdding] = useState(false);
  /** The one opened from its card, on what was read or on the form, and why it
      was opened for them, when it was. */
  const [opened, setOpened] = useState<{ id: string; edit: boolean; problem: string | null } | null>(null);
  const shown = opened ? recipes.find((recipe) => recipe.id === opened.id) : undefined;
  const [source, setSource] = useState<ImportTab>("image");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Send was pressed too soon: said only for as long as it is true.
  const [held, setHeld] = useState(false);
  const wait = held && guest.reading ? "We're still reading your recipe. Give it a moment." : null;
  const [sent, setSent] = useState<SubmittedRecipe[]>([]);
  /** Send was pressed and the collection had stopped taking them: how many it refused. */
  const [unsent, setUnsent] = useState(0);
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
    const dishPhoto = recipe.dishPhoto && (await croppedPhoto(recipe.dishPhoto, PHOTO_ASPECT, recipe.dishCrop));
    const photos = photosToSend({ dishPhoto, photos: recipe.photos });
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
    setNameError(null);
    setHeld(false);
    if (!name.trim()) {
      setNameError("Add your name so they know who it's from.");
      nameInput.current?.focus();
      return;
    }
    if (guest.reading) {
      setHeld(true);
      return;
    }
    if (guest.incomplete) {
      setOpened({ id: guest.incomplete.id, edit: true, problem: INCOMPLETE });
      return;
    }
    setPhase("sending");
    try {
      window.localStorage.setItem(NAME_KEY, name.trim());
    } catch {
      // Fine: they type it next time.
    }
    const batch = recipes;
    guest.keep();
    for (const [index, recipe] of batch.entries()) {
      const outcome = await sendOne(recipe, recipe.note);
      if (outcome === "ok") {
        guest.delivered(recipe.submissionKey);
        continue;
      }
      track("collection_send_failed", { collectionId: link.collectionId, method: recipe.method, reason: outcome });
      // What went is out of the list; the rest stays to be sent again.
      batch.slice(0, index).forEach((done) => guest.remove(done.id));
      setPhase("form");
      const state = linkStateOf(outcome);
      if (state) {
        setUnsent(batch.length - index);
        setLinkState(state);
        return;
      }
      if (outcome === "invalid") {
        setOpened({ id: recipe.id, edit: true, problem: "This one didn't send. Check its name, ingredients and steps." });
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
      submitLabel="Add recipe"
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

  function read(from: GuestSource) {
    setError(null);
    void guest.add(from);
    setAdding(false);
  }

  // The print page around a preview has a main of its own.
  const Page = previewing ? "div" : "main";
  /** Takes nothing now, and they aren't looking at what they just sent. */
  const finished = !open && !(phase === "done" && sent.length > 0);

  return (
    <Page className={`px-cp-4 text-ink ${finished ? "flex flex-1 flex-col justify-center bg-page sm:justify-start" : "bg-card"} ${previewing ? "py-cp-5 sm:bg-transparent" : "min-h-dvh py-cp-5 sm:bg-page sm:py-cp-7"}`}>
      <div
        ref={cardRef}
        // The form is the whole screen on a phone, a card on anything bigger
        // (Amelia, 2026-12-28). Closed, it is a small card everywhere.
        className={`mx-auto w-full scroll-mt-cp-4 ${
          finished
            ? "max-w-md rounded-2xl border border-line bg-card p-cp-6"
            : "max-w-xl sm:rounded-2xl sm:border sm:border-line sm:bg-card sm:p-cp-6"
        }`}
      >
        {phase === "done" && sent.length > 0 ? (
          <ThankYou
            name={name.trim()}
            owner={link.ownerName || "the organizer"}
            recipes={sent}
            collectionId={link.collectionId}
            onAddAnother={addAnother}
          />
        ) : !open ? (
          <div className="py-cp-3 text-center">
            {link.coverUrl ? (
              <div className="mx-auto mb-cp-5 aspect-[3/2] w-1/2 overflow-hidden rounded-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={link.coverUrl} alt="" className="h-full w-full object-cover" style={preview?.coverStyle} />
              </div>
            ) : null}
            <p className="break-words text-cp-body text-ink-soft">{link.title}</p>
            <h1 className="mt-cp-1 text-balance text-cp-h2-lg font-bold leading-tight">{notTaking(linkState, owner).title}</h1>
            <p className="mt-cp-3 text-balance text-cp-body text-ink-soft">{notTaking(linkState, owner).body}</p>
            {unsent > 0 ? (
              <p role="alert" className="mt-cp-3 text-cp-body">
                {unsent === 1 ? "Your recipe wasn't sent." : `${unsent} of your recipes weren't sent.`}
              </p>
            ) : null}
            {sent.length > 0 ? (
              <p className="mt-cp-3 text-cp-body">
                {owner} did get {sent.length === 1 ? "1 recipe" : `${sent.length} recipes`} from you.
              </p>
            ) : null}
            {/* Nothing to send here, so the way on is a book of their own (Amelia, 2026-12-29). */}
            <Link
              href="/?make=cookbook"
              className="btn btn-primary mt-cp-5"
              onClick={() => track("collection_start_own_clicked", { collectionId: link.collectionId, target: "collection" })}
            >
              Start your cookbook
              <ArrowRightIcon size={ICON_SIZE.md} />
            </Link>
          </div>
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
                    {link.ownerName.trim()
                      ? `${link.ownerName.trim()} invited you to contribute to`
                      : "You're invited to contribute to"}
                  </p>
                  <h1 className="mt-cp-1 break-words text-cp-h2-lg font-bold leading-tight">{link.title}</h1>
                </div>
              </div>
              {link.message ? <p className="mt-cp-3 whitespace-pre-line text-cp-body">{link.message}</p> : null}
            </header>
            <hr className="my-cp-5 border-line" />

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
                  <ul className="flex flex-col gap-cp-2">
                    {recipes.map((recipe) => (
                      <GuestRecipeRow
                        key={recipe.id}
                        recipe={recipe}
                        onOpen={() => setOpened({ id: recipe.id, edit: false, problem: null })}
                        onEdit={() => setOpened({ id: recipe.id, edit: true, problem: null })}
                        onRemove={() => {
                          guest.remove(recipe.id);
                          setError(null);
                        }}
                        onChange={(changes) => guest.patch(recipe.id, changes)}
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
                    className="btn btn-secondary w-full"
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
                  {wait || error ? (
                    <p role="alert" className="field-error mb-cp-2 mt-0">
                      {wait ?? error}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-primary w-full"
                    aria-busy={sending || undefined}
                    onClick={() => void send()}
                  >
                    {sending ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
                    {recipes.length > 1 ? `Send ${recipes.length} recipes` : "Send recipe"}
                  </button>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
      {phase !== "done" ? (
        // Under the card, not in it (Amelia, 2026-12-28).
        <div className="mx-auto mt-cp-5 flex w-full max-w-xl justify-center">
          <MadeWithRecipePrinter collectionId={link.collectionId} />
        </div>
      ) : null}
      {open && adding ? (
        <ContributorDialog title="Add another recipe" onClose={() => setAdding(false)}>
          {importPanel}
        </ContributorDialog>
      ) : null}
      {open && opened && shown ? (
        <GuestRecipeDialog
          key={shown.id}
          recipe={shown}
          edit={opened.edit}
          problem={opened.problem}
          onSave={(form) => {
            // Theirs now, so there is nothing left to say about how it was read.
            guest.patch(shown.id, { form, notice: undefined });
            setOpened(null);
          }}
          onClose={() => setOpened(null)}
        />
      ) : null}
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
      {/* The same short card they sent it from, one recipe or ten (Amelia, 2026-12-31). */}
      <ul className="flex flex-col gap-cp-2">
        {recipes.map((recipe, index) => (
          <li key={index} className="rounded-lg bg-[color-mix(in_srgb,var(--cp-ink)_4%,var(--cp-card))] px-cp-4 py-cp-3">
            <p className="break-words font-bold">{recipe.title}</p>
            <p className="text-cp-small text-ink-soft">{recipeCounts(submissionFormFrom(recipe))}</p>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-secondary w-full" onClick={onAddAnother}>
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
function notTaking(state: LinkState, owner: string): { title: string; body: string } {
  if (state === "not_found") {
    return { title: "This link isn't collecting recipes", body: "Ask whoever sent it for the latest link." };
  }
  return {
    title: "The cookbook is coming together!",
    body:
      state === "full"
        ? `${owner} has all the recipes this cookbook can take.`
        : `${owner} is putting the cookbook together and isn't collecting any more recipes right now.`,
  };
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
 * and a button to it. Starting a collection of their own sits under it, for
 * the ones who came here planning a book. On a soft blue panel, so it reads as
 * ours and not as more of their thank-you; the warm one looked like an error
 * (Amelia, 2026-12-31).
 */
function ExploreRecipePrinter({ collectionId }: { collectionId: string }) {
  return (
    <section className="mt-cp-3 flex flex-col items-center rounded-xl bg-[var(--cp-accent-soft)] p-cp-5 text-center">
      <LogoMark size={40} rounded={0} />
      <h2 className="mt-cp-3 text-balance text-cp-h2 font-bold leading-tight">Want to print your own recipes?</h2>
      <p className="mt-cp-2 text-balance text-cp-body">
        RecipePrinter turns your favorite recipes into printable recipe cards and custom cookbooks.
      </p>
      <Link
        href="/"
        className="btn btn-primary mt-cp-4"
        onClick={() => track("collection_start_own_clicked", { collectionId, target: "print" })}
      >
        Explore RecipePrinter
        <ArrowRightIcon size={ICON_SIZE.md} />
      </Link>
      <Link
        href="/collect-recipes"
        className="mt-cp-2 inline-flex min-h-[44px] items-center text-cp-body font-semibold text-ink underline underline-offset-2 hover:text-ink"
        onClick={() => track("collection_start_own_clicked", { collectionId, target: "collection" })}
      >
        Start your own collection
      </Link>
    </section>
  );
}
