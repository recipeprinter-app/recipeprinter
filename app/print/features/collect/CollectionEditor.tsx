"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import { CoverPhotoField } from "@/app/print/features/collect/CoverPhotoField";
import { ShareCollectionDialog } from "@/app/print/features/collect/ShareCollectionDialog";
import { SegmentedControl, Switch } from "@/components/Controls";
import { cropStyle, PHOTO_ASPECT, type CroppedPhoto } from "@/components/PhotoField";
import { ArrowLeftIcon, ICON_SIZE, ShareIcon, SpinnerIcon } from "@/components/icons";
import { collectionFull, type RecipeCollection } from "@/lib/book/collection";
import type { CollectionDetails } from "@/lib/collections";
import { FULL_PHOTO, isCropped } from "@/lib/coverPhoto";

/**
 * A collection's page, being made: its words and photo on one side, the page
 * people will open on the other, changing as they type (Amelia, 2026-12-28).
 * The same editor makes a collection and changes one later. The preview is
 * the contributor's own page (app/c/ContributorFlow), so it can't drift from
 * it. A phone has room for one side at a time, so it switches between them.
 *
 * The same window holds what people sent (`recipes`), with a switch between the
 * two at the top, there from the start so it's clear where they will be. The
 * form stays mounted behind the recipes, so switching loses nothing typed, and
 * Save stays in reach until it is saved.
 *
 * Without Studio the link takes nothing, so there is nothing to share or edit:
 * only what people already sent, which is theirs to add (Amelia, 2027-01-01).
 */
export function CollectionEditor({
  heading,
  collection,
  justPublished = false,
  canCollect = true,
  declined = 0,
  onNewLink,
  initial,
  initialCover,
  notice = null,
  bookPhotos,
  submitLabel,
  studioPrice,
  onChange,
  onBeforeSubmit,
  submitSignal = 0,
  onSubmit,
  emails = null,
  onClose,
  recipes,
}: {
  heading: string;
  /** The one being changed, which the header shares; absent while it is being made. */
  collection?: RecipeCollection;
  /** Made a moment ago: opens on sharing it, the next thing to do. */
  justPublished?: boolean;
  canCollect?: boolean;
  /** How many sent recipes were declined: each gave its place back. */
  declined?: number;
  /** Replaces the link; answers with what to tell them when it didn't, or null. */
  onNewLink?: () => Promise<string | null>;
  initial: CollectionDetails;
  /** The cover as it was left, crop and all, for one still being made. */
  initialCover?: CroppedPhoto;
  /** Something to know as it opens. */
  notice?: string | null;
  bookPhotos: string[];
  submitLabel: string;
  /** What publishing takes, for someone without it: "Studio ($9.99/month)". */
  studioPrice?: string;
  /** Everything in the form, each time something in it changes. */
  onChange?: (now: Omit<CollectionDetails, "coverUrl"> & { cover: CroppedPhoto }) => void;
  /** Asked before anything is saved or uploaded: null to go on, else what to
      tell them, or nothing to tell ("") when something else has opened. */
  onBeforeSubmit?: (now: Omit<CollectionDetails, "coverUrl"> & { cover: CroppedPhoto }) => Promise<string | null>;
  /** Goes up when a press that had to wait can carry on. */
  submitSignal?: number;
  /** Saves it; answers with what to tell them when it didn't, or null. */
  onSubmit: (details: CollectionDetails, accepting: boolean, emails?: boolean) => Promise<string | null>;
  /** Whether we email them when recipes are waiting; null until that is known. */
  emails?: boolean | null;
  onClose: () => void;
  /** What people sent, or where it will be while the collection is being made. */
  recipes: {
    showing: boolean;
    onShow: (show: boolean) => void;
    /** The sent recipe open to read, which the header names. */
    reading: { title: string; facts: ReactNode } | null;
    content: ReactNode;
  };
}) {
  const [title, setTitle] = useState(initial.title);
  const [ownerName, setOwnerName] = useState(initial.ownerName);
  const [message, setMessage] = useState(initial.message);
  const [cover, setCover] = useState<CroppedPhoto>(initialCover ?? { url: initial.coverUrl, crop: FULL_PHOTO });
  // Paused (no plan) takes nothing, so it reads as off.
  const [accepting, setAccepting] = useState(!collection || (canCollect && collection.status !== "closed"));
  /** As they set it here, until it is saved. */
  const [emailsPicked, setEmailsPicked] = useState<boolean | null>(null);
  const emailMe = emailsPicked ?? emails;
  const emailsChanged = emailMe !== emails;
  const [saved, setSaved] = useState({ title, ownerName, message, cover, accepting });
  const unsaved =
    title !== saved.title ||
    ownerName !== saved.ownerName ||
    message !== saved.message ||
    !samePhoto(cover, saved.cover) ||
    accepting !== saved.accepting ||
    emailsChanged;
  /** Publishing one for the first time needs no changes: it starts filled in. */
  const nothingToSave = Boolean(collection) && !unsaved;
  const manages = !collection || canCollect;
  const showingRecipes = recipes.showing || !manages;
  const reading = showingRecipes ? recipes.reading : null;
  const full = Boolean(collection && collectionFull(collection, declined));
  const [side, setSide] = useState<"edit" | "preview">("edit");
  const [sharing, setSharing] = useState(false);
  // Once the editor is up, not with it: opened together, this one goes under
  // the editor in the browser's history, and Back closes the wrong one.
  useEffect(() => {
    if (justPublished) setSharing(true);
  }, [justPublished]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice);

  const changed = useRef(onChange);
  changed.current = onChange;
  const asOpened = useRef({ title, ownerName, message, cover });
  useEffect(() => {
    const before = asOpened.current;
    if (title === before.title && ownerName === before.ownerName && message === before.message && cover === before.cover) return;
    asOpened.current = { title, ownerName, message, cover };
    changed.current?.({ title, ownerName, message, cover });
  }, [title, ownerName, message, cover]);

  // Only to look at: nothing in it takes focus or a press. React 18 doesn't
  // pass `inert` through as a prop.
  const previewRef = useCallback((node: HTMLDivElement | null) => {
    node?.toggleAttribute("inert", true);
  }, []);

  /** The cover as the link keeps it: one stored photo, already cropped. */
  async function storedCover(): Promise<string | null> {
    if (!cover.url) return null;
    const { materializeDataUrl, storeCroppedPhoto } = await import("@/lib/photoStorage");
    if (isCropped(cover.crop)) return storeCroppedPhoto(cover.url, PHOTO_ASPECT, cover.crop);
    return (await materializeDataUrl(cover.url)) ?? null;
  }

  async function submit() {
    setBusy(true);
    setError(null);
    let failure: string | null;
    try {
      const stop = (await onBeforeSubmit?.({ title, ownerName, message, cover })) ?? null;
      if (stop !== null) {
        setBusy(false);
        if (stop) showError(stop);
        return;
      }
      const coverUrl = await storedCover();
      const details = { title, ownerName, message, coverUrl };
      failure = await (emailsPicked !== null && emailsChanged ? onSubmit(details, accepting, emailsPicked) : onSubmit(details, accepting));
      if (!failure) {
        // Stored already cropped, so saving again doesn't store it again. One
        // picked since is still theirs to save.
        const stored = { url: coverUrl, crop: FULL_PHOTO };
        setCover((now) => (now === cover ? stored : now));
        setSaved({ title, ownerName, message, cover: stored, accepting });
      }
    } catch (coverError) {
      console.warn("RecipePrinter: collection cover did not save", coverError);
      failure = "Your cover photo didn't save. Try again, or choose another one.";
    }
    setBusy(false);
    if (failure) showError(failure);
  }

  function showError(message: string) {
    setError(message);
    setSide("edit");
    recipes.onShow(false);
  }

  const answered = useRef(0);
  const submitLatest = useRef(submit);
  submitLatest.current = submit;
  useEffect(() => {
    if (submitSignal <= answered.current) return;
    answered.current = submitSignal;
    void submitLatest.current();
  }, [submitSignal]);

  return (
    <>
      <header className="flex flex-shrink-0 items-center gap-cp-3 border-b border-line px-cp-4 py-cp-2">
        <button type="button" className="icon-close-btn -mx-cp-2 shrink-0" onClick={onClose} aria-label="Back">
          <ArrowLeftIcon size={ICON_SIZE.md} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 id="collection-editor-title" className="truncate text-cp-h2 font-bold">
            {reading ? reading.title : heading}
          </h2>
          {reading ? <p className="truncate text-cp-caption text-ink-soft">{reading.facts}</p> : null}
        </div>
        {reading || !manages ? null : (
          <SegmentedControl
            className="hidden shrink-0 md:flex"
            label="Show"
            value={showingRecipes ? "recipes" : "form"}
            onChange={(next) => recipes.onShow(next === "recipes")}
            options={[
              { id: "recipes", label: "Collected recipes" },
              { id: "form", label: "Edit form" },
            ]}
          />
        )}
        <div className={`flex shrink-0 items-center justify-end gap-cp-3 ${reading ? "" : "md:flex-1"}`}>
          {collection && manages && !reading ? (
            // The icon alone on a phone, where the word would cut the title short.
            <button
              type="button"
              className="btn btn-secondary btn-compact shrink-0"
              aria-label="Share"
              onClick={() => setSharing(true)}
            >
              <ShareIcon size={ICON_SIZE.md} />
              <span className="hidden sm:inline">Share</span>
            </button>
          ) : null}
          {!manages || (showingRecipes && (reading || nothingToSave)) ? null : (
            <button
              type="button"
              className="btn btn-primary btn-compact shrink-0"
              disabled={busy || !title.trim() || nothingToSave}
              onClick={() => void submit()}
            >
              {busy ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
              {submitLabel}
            </button>
          )}
        </div>
      </header>
      {reading || !manages ? null : (
        // A phone's one switch: the form's two sides, and the recipes beside them.
        <div className="flex-shrink-0 px-cp-5 py-cp-3 md:hidden">
          <SegmentedControl<"recipes" | "edit" | "preview">
            label="Show"
            value={showingRecipes ? "recipes" : side}
            onChange={(next) => {
              if (next !== "recipes") setSide(next);
              recipes.onShow(next === "recipes");
            }}
            options={[
              { id: "recipes", label: "Recipes" },
              { id: "edit", label: "Edit" },
              { id: "preview", label: "Preview" },
            ]}
          />
        </div>
      )}
      {showingRecipes ? (
        <div className="mx-auto flex min-h-0 w-full max-w-[640px] flex-1 flex-col">{recipes.content}</div>
      ) : null}
      <div className={`${showingRecipes ? "hidden" : "grid"} min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[min(400px,45%)_minmax(0,1fr)]`}>
        <div className={`col-start-1 row-start-1 overflow-y-auto p-cp-5 pt-cp-3 md:pt-cp-5 ${side === "edit" ? "" : "hidden"} md:block`}>
          <div className="flex flex-col gap-cp-5">
            {error ? (
              <p role="alert" className="field-error">
                {error}
              </p>
            ) : null}
            {collection ? (
              <label className="flex cursor-pointer items-center justify-between gap-cp-3 rounded bg-[var(--cp-surface-muted)] px-cp-4 py-cp-3">
                <span className="text-cp-body font-bold">Accepting recipes</span>
                <Switch label="Accepting recipes" checked={accepting} disabled={busy} onChange={setAccepting} />
              </label>
            ) : null}
            {collection && emailMe !== null ? (
              <label className="flex cursor-pointer items-center justify-between gap-cp-3 rounded bg-[var(--cp-surface-muted)] px-cp-4 py-cp-3">
                <span>
                  <span className="block text-cp-body font-bold">Email me about new recipes</span>
                  <span className="block text-cp-caption text-ink-soft">At most once a day while recipes are waiting</span>
                </span>
                <Switch label="Email me about new recipes" checked={emailMe} disabled={busy} onChange={setEmailsPicked} />
              </label>
            ) : null}
            {!collection && studioPrice ? (
              <p className="rounded bg-[var(--cp-surface-muted)] px-cp-4 py-cp-3 text-cp-body text-ink-soft">
                <span className="font-bold text-ink">Set up your page for free.</span> You&apos;ll need {studioPrice} to publish and
                share it.
              </p>
            ) : null}
            <CoverPhotoField value={cover} images={bookPhotos} onChange={setCover} />
            <div>
              <label className="field-label" htmlFor="collection-title">
                Title
              </label>
              <input
                id="collection-title"
                className="field"
                value={title}
                maxLength={200}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="collection-message">
                Message
              </label>
              <textarea
                id="collection-message"
                className="field"
                rows={5}
                maxLength={1000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="collection-owner">
                Your name, as people will see it
              </label>
              <input
                id="collection-owner"
                className="field"
                value={ownerName}
                maxLength={60}
                onChange={(event) => setOwnerName(event.target.value)}
              />
            </div>
          </div>
        </div>
        <div
          className={`col-start-1 row-start-1 min-h-0 flex-col bg-[var(--cp-surface-muted)] md:col-start-2 md:flex ${
            side === "preview" ? "flex" : "hidden"
          }`}
          role="group"
          aria-label="Preview"
        >
          {/* A phone's switch already says so. */}
          <p className="hidden flex-shrink-0 px-cp-5 pt-cp-3 text-center text-cp-caption text-ink-soft md:block">Live preview</p>
          <div className={`min-h-0 flex-1 overflow-y-auto sm:bg-transparent ${accepting && !full ? "bg-card" : "bg-page"}`}>
            <div ref={previewRef} className="flex min-h-full flex-col">
              <ContributorFlow
                token=""
                link={{ collectionId: "", title, message, ownerName, coverUrl: cover.url, status: "open" }}
                preview={{ coverStyle: cropStyle(cover.crop), state: accepting ? (full ? "full" : "open") : "closed" }}
              />
            </div>
          </div>
        </div>
      </div>
      {collection && manages && sharing ? (
        <ShareCollectionDialog
          collection={collection}
          published={justPublished}
          paused={collection.status === "closed"}
          // Nobody has the first link yet.
          onNewLink={justPublished ? undefined : onNewLink}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </>
  );
}

/** The same photo, cropped the same: picking it again changes nothing. */
function samePhoto(a: CroppedPhoto, b: CroppedPhoto): boolean {
  return a.url === b.url && JSON.stringify(cropStyle(a.crop)) === JSON.stringify(cropStyle(b.crop));
}
