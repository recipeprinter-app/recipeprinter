"use client";

import { useCallback, useRef, useState } from "react";
import { submissionFormComplete, type CollectionState } from "@/lib/book/collection";
import {
  MAX_GUEST_RECIPES,
  readingRecipe,
  readyRecipe,
  roomFor,
  withReadFailed,
  withRecipesRead,
  type GuestRecipe,
} from "@/lib/book/guestRecipes";
import { methodOf, readForCollection, sendablePhoto, type GuestSource } from "@/lib/collectionRead";
import { newCollectionKey, reserveCollectionRead } from "@/lib/collections";
import { isPdf } from "@/lib/pdfImport";
import type { QueueItem } from "@/types/recipe";

const READ_FAILED: Record<GuestSource["kind"], string> = {
  files: "We couldn't read a recipe in that. You can type it in here instead.",
  url: "We couldn't read a recipe at that link. You can type it in here instead.",
  text: "We couldn't sort that into ingredients and steps. What you typed is below, so you can finish it here.",
};

const LABEL: Record<GuestSource["kind"], string> = {
  files: "your photos",
  url: "your link",
  text: "your recipe",
};

/**
 * The recipes a contributor is about to send, and the one open in the dialog
 * (Amelia, 2026-12-28): what a read finds is a draft to check, which joins the
 * list when they add it. A recipe already there is edited as a draft too, and
 * put back when they save. Several found at once go straight to the list.
 * Rules are lib/book/guestRecipes.
 */
export function useGuestRecipes({
  token,
  onLinkState,
}: {
  token: string;
  /** The collection stopped taking recipes. */
  onLinkState: (state: CollectionState | "not_found") => void;
}) {
  const [recipes, setRecipes] = useState<GuestRecipe[]>([]);
  const [draft, setDraft] = useState<GuestRecipe | null>(null);
  // Reads and photos finish whenever they finish, so each works from what is
  // there then, not from what was when it began.
  const list = useRef(recipes);
  const open = useRef(draft);
  const commit = useCallback((next: GuestRecipe[]) => {
    list.current = next;
    setRecipes(next);
  }, []);
  const show = useCallback((next: GuestRecipe | null) => {
    open.current = next;
    setDraft(next);
  }, []);
  const [message, setMessage] = useState<string | null>(null);
  const saved = draft ? recipes.find((entry) => entry.id === draft.id) : undefined;

  /** Reads one in, as the draft from the start. Closed meanwhile, what it found is left out. */
  async function add(source: GuestSource) {
    setMessage(null);
    if (roomFor(list.current) === 0) return;
    const id = newCollectionKey();
    const reading = readingRecipe(id, methodOf(source), LABEL[source.kind]);
    show(reading);
    const closed = () => open.current?.id !== id;
    const keptText = source.kind === "text" ? source.text : undefined;

    // The read's own id: the entry's is what it will be sent under.
    const importId = newCollectionKey();
    const reserved = await reserveCollectionRead(token, importId);
    if (closed()) return;
    if (reserved === "closed" || reserved === "paused" || reserved === "full" || reserved === "not_found") {
      show(null);
      onLinkState(reserved);
      return;
    }
    if (reserved !== "ok") {
      const why = reserved === "rate_limited" ? "Lots of recipes are coming in right now." : "We couldn't read it right now.";
      show(withReadFailed([reading], id, `${why} You can type it in here instead.`, { text: keptText })[0]!);
      return;
    }

    const read = await readForCollection(source, importId);
    if (closed()) return;
    if (read.recipes.length === 0) {
      show(withReadFailed([reading], id, READ_FAILED[source.kind], { photos: read.photos, text: keptText })[0]!);
      return;
    }
    if (read.recipes.length === 1) {
      show(withRecipesRead([reading], id, read.recipes, read.photos, newCollectionKey).list[0]!);
      return;
    }
    const result = withRecipesRead([...list.current, reading], id, read.recipes, read.photos, newCollectionKey);
    commit(result.list);
    show(null);
    if (result.dropped > 0) {
      setMessage(`You can send ${MAX_GUEST_RECIPES} recipes at a time, so ${result.dropped} didn't fit. Send these, then add the rest.`);
    }
  }

  /** Recipes picked from a Paprika export, already read. Answers how many there was room for. */
  async function addReady(items: QueueItem[]): Promise<number> {
    setMessage(null);
    const ready: GuestRecipe[] = [];
    for (const item of items) {
      if (!item.recipe) continue;
      // Paprika keeps a picture of the dish, not of the recipe.
      const [dishPhoto = null] = await sendablePhoto(item.localPhotoId ? item.recipe.image : undefined);
      ready.push({ ...readyRecipe(item.id, newCollectionKey(), "paprika", item.recipe, []), dishPhoto });
    }
    const taken = ready.slice(0, roomFor(list.current));
    if (taken.length === 1) show(taken[0]!);
    else commit([...list.current, ...taken]);
    return taken.length;
  }

  const patch = (changes: Partial<GuestRecipe>) => {
    if (open.current) show({ ...open.current, ...changes });
  };

  /** Their picture of the dish. Answers what went wrong, if anything did. */
  async function addDishPhoto(file: File): Promise<string | null> {
    const id = open.current?.id;
    const patchIfOpen = (changes: Partial<GuestRecipe>) => {
      if (open.current?.id === id) patch(changes);
    };
    const { prepareImageDataUrls, validateImageFiles } = await import("@/lib/imageImport");
    if (isPdf(file)) return "Choose a photo, like a JPG or PNG.";
    const invalid = validateImageFiles([file]);
    if (invalid) return invalid.message;
    patchIfOpen({ addingPhoto: true });
    try {
      const [dishPhoto = null] = await prepareImageDataUrls([file]);
      patchIfOpen({ dishPhoto, addingPhoto: false });
      return null;
    } catch {
      patchIfOpen({ addingPhoto: false });
      return "We couldn't open that photo. Try another one, like a JPG or PNG.";
    }
  }

  return {
    recipes,
    /** The one open in the dialog. */
    draft,
    /** It is on the list already. */
    editing: Boolean(saved),
    /** Closing it would lose something. */
    unsaved: Boolean(draft && draft.status === "ready" && draft !== saved),
    room: roomFor(recipes),
    /** The first one with no name, or neither ingredients nor steps. */
    incomplete: () => list.current.find((entry) => !submissionFormComplete(entry.form)),
    message,
    add,
    addReady,
    addDishPhoto,
    patch,
    edit: (id: string) => show(list.current.find((entry) => entry.id === id) ?? null),
    discard: () => show(null),
    /** The draft onto the list, or back where it was. */
    keep: () => {
      const kept = open.current;
      if (!kept) return;
      commit(
        list.current.some((entry) => entry.id === kept.id)
          ? list.current.map((entry) => (entry.id === kept.id ? kept : entry))
          : [...list.current, kept],
      );
      show(null);
    },
    remove: (id: string) => {
      commit(list.current.filter((entry) => entry.id !== id));
      setMessage(null);
    },
    clear: () => {
      commit([]);
      show(null);
      setMessage(null);
    },
  };
}
