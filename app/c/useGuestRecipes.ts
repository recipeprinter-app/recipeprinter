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
 * The recipes a contributor is about to send: read as they are added, and
 * theirs to fix or take out until they go. Rules are lib/book/guestRecipes.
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
  // Reads finish whenever they finish, so each works from the list as it is
  // then, not as it was when the read began.
  const current = useRef(recipes);
  const commit = useCallback((next: GuestRecipe[]) => {
    current.current = next;
    setRecipes(next);
  }, []);
  /** The one open to check or edit, once there are several. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  /** Reads one in. Answers how many recipes it turned out to be. It is open
      from the start; closed meanwhile, it stays closed. */
  async function add(source: GuestSource): Promise<number> {
    setMessage(null);
    if (roomFor(current.current) === 0) return 0;
    const id = newCollectionKey();
    setOpenId(id);
    commit([...current.current, readingRecipe(id, methodOf(source), LABEL[source.kind])]);
    const keptText = source.kind === "text" ? source.text : undefined;

    // The read's own id: the entry's is what it will be sent under.
    const importId = newCollectionKey();
    const reserved = await reserveCollectionRead(token, importId);
    if (reserved === "closed" || reserved === "paused" || reserved === "full" || reserved === "not_found") {
      onLinkState(reserved);
      return 0;
    }
    if (reserved !== "ok") {
      const why = reserved === "rate_limited" ? "Lots of recipes are coming in right now." : "We couldn't read it right now.";
      commit(withReadFailed(current.current, id, `${why} You can type it in here instead.`, { text: keptText }));
      return 1;
    }

    const read = await readForCollection(source, importId);
    if (read.recipes.length === 0) {
      commit(withReadFailed(current.current, id, READ_FAILED[source.kind], { photos: read.photos, text: keptText }));
      return 1;
    }
    const result = withRecipesRead(current.current, id, read.recipes, read.photos, newCollectionKey);
    commit(result.list);
    // One recipe is there to be checked; several are a list to look over.
    if (read.recipes.length > 1) setOpenId((now) => (now === id ? null : now));
    if (result.dropped > 0) {
      setMessage(`You can send ${MAX_GUEST_RECIPES} recipes at a time, so ${result.dropped} didn't fit. Send these, then add the rest.`);
    }
    return read.recipes.length;
  }

  /** Recipes picked from a Paprika export, already read. Answers how many went in. */
  async function addReady(items: QueueItem[]): Promise<number> {
    setMessage(null);
    const ready: GuestRecipe[] = [];
    for (const item of items) {
      if (!item.recipe) continue;
      // Paprika keeps a picture of the dish, not of the recipe.
      const [dishPhoto = null] = await sendablePhoto(item.localPhotoId ? item.recipe.image : undefined);
      ready.push({ ...readyRecipe(item.id, newCollectionKey(), "paprika", item.recipe, []), dishPhoto });
    }
    const taken = ready.slice(0, roomFor(current.current));
    commit([...current.current, ...taken]);
    setOpenId(null);
    return taken.length;
  }

  const patch = (id: string, changes: Partial<GuestRecipe>) =>
    commit(current.current.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)));

  /** Their picture of the dish. Answers what went wrong, if anything did. */
  async function addDishPhoto(id: string, file: File): Promise<string | null> {
    const { prepareImageDataUrls, validateImageFiles } = await import("@/lib/imageImport");
    if (isPdf(file)) return "Choose a photo, like a JPG or PNG.";
    const invalid = validateImageFiles([file]);
    if (invalid) return invalid.message;
    patch(id, { addingPhoto: true });
    try {
      const [dishPhoto = null] = await prepareImageDataUrls([file]);
      patch(id, { dishPhoto, addingPhoto: false });
      return null;
    } catch {
      patch(id, { addingPhoto: false });
      return "We couldn't open that photo. Try another one, like a JPG or PNG.";
    }
  }

  const remove = (id: string) => {
    commit(current.current.filter((entry) => entry.id !== id));
    setMessage(null);
  };

  return {
    recipes,
    latest: () => current.current,
    room: roomFor(recipes),
    reading: recipes.some((entry) => entry.status === "reading"),
    addingPhoto: recipes.some((entry) => entry.addingPhoto),
    /** The first one with no name, or neither ingredients nor steps. */
    incomplete: () => current.current.find((entry) => !submissionFormComplete(entry.form)),
    openId,
    setOpenId,
    message,
    add,
    addReady,
    addDishPhoto,
    patch,
    remove,
    clear: () => {
      commit([]);
      setOpenId(null);
      setMessage(null);
    },
  };
}
