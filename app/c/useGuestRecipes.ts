"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { submissionFormComplete, type CollectionState } from "@/lib/book/collection";
import {
  MAX_GUEST_RECIPES,
  readingRecipe,
  readyRecipe,
  roomFor,
  withReadFailed,
  withReadsStopped,
  withRecipesRead,
  type GuestRecipe,
} from "@/lib/book/guestRecipes";
import { methodOf, readForCollection, sendablePhoto, type GuestSource } from "@/lib/collectionRead";
import { newCollectionKey, reserveCollectionRead } from "@/lib/collections";
import { keepGuestDraft, readGuestDraft } from "@/lib/guestDraft";
import type { QueueItem } from "@/types/recipe";

const READ_FAILED: Record<GuestSource["kind"], string> = {
  files: "We couldn't read a recipe in that. You can type it in instead.",
  url: "We couldn't read a recipe at that link. You can type it in instead.",
  text: "We couldn't sort that into ingredients and steps. You can do it yourself.",
};

const LABEL: Record<GuestSource["kind"], string> = {
  files: "your photos",
  url: "your link",
  text: "your recipe",
};

const READ_STOPPED = "The page reloaded before we finished reading this one. You can type it in instead.";

/**
 * The recipes a contributor is about to send. What they add goes straight on
 * the list, from the moment it starts being read, and opens there to be looked
 * over (Amelia, 2026-12-28). Rules are lib/book/guestRecipes. They stay through
 * a reload until they are sent (lib/guestDraft).
 */
export function useGuestRecipes({
  token,
  draftId,
  onLinkState,
  onReadFailed,
}: {
  token: string;
  /** The collection they are for; null in the organizer's preview, which keeps nothing. */
  draftId: string | null;
  /** The collection stopped taking recipes. */
  onLinkState: (state: CollectionState | "not_found") => void;
  /** Something they gave couldn't be read, and why. */
  onReadFailed: (method: GuestRecipe["method"], reason: "unreadable" | "rate_limited" | "unavailable") => void;
}) {
  const [recipes, setRecipes] = useState<GuestRecipe[]>([]);
  // Reads and photos finish whenever they finish, so each works from what is
  // there then, not from what was when it began.
  const list = useRef(recipes);
  const commit = useCallback((next: GuestRecipe[]) => {
    list.current = next;
    setRecipes(next);
  }, []);
  /** The one shown in full: the last one added, or none when several came at once. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  /** Stored already, though still listed while the rest go. */
  const delivered = useRef(new Set<string>());
  const keep = useCallback(() => {
    if (draftId) keepGuestDraft(draftId, list.current.filter((entry) => !delivered.current.has(entry.submissionKey)));
  }, [draftId]);
  useEffect(() => {
    if (!draftId) return;
    const kept = readGuestDraft(draftId);
    if (kept.length === 0) return;
    commit(withReadsStopped(kept, READ_STOPPED));
    setOpenId(kept.at(-1)!.id);
  }, [draftId, commit]);
  // A moment after the last change, and on the way out: photos make it big.
  useEffect(() => {
    if (!draftId) return;
    const timer = window.setTimeout(keep, 300);
    return () => window.clearTimeout(timer);
  }, [recipes, draftId, keep]);
  useEffect(() => {
    const leaving = () => {
      if (document.visibilityState === "hidden") keep();
    };
    window.addEventListener("pagehide", keep);
    document.addEventListener("visibilitychange", leaving);
    return () => {
      window.removeEventListener("pagehide", keep);
      document.removeEventListener("visibilitychange", leaving);
    };
  }, [keep]);

  const patch = (id: string, changes: Partial<GuestRecipe>) =>
    commit(list.current.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)));
  const remove = (id: string) => commit(list.current.filter((entry) => entry.id !== id));

  /** Reads one in. Taken off the list meanwhile, what it found is left out. */
  async function add(source: GuestSource) {
    setMessage(null);
    if (roomFor(list.current) === 0) return;
    const id = newCollectionKey();
    const keptText = source.kind === "text" ? source.text : undefined;
    commit([...list.current, readingRecipe(id, methodOf(source), LABEL[source.kind], keptText)]);
    setOpenId(id);

    // The read's own id: the entry's is what it will be sent under.
    const importId = newCollectionKey();
    const reserved = await reserveCollectionRead(token, importId);
    if (reserved === "closed" || reserved === "paused" || reserved === "full" || reserved === "not_found") {
      // Nothing can be sent, but what they typed is kept in case it opens again.
      if (keptText) commit(withReadFailed(list.current, id, READ_FAILED.text, { text: keptText }));
      else remove(id);
      onLinkState(reserved);
      return;
    }
    if (reserved !== "ok") {
      onReadFailed(methodOf(source), reserved === "rate_limited" ? "rate_limited" : "unavailable");
      const why = reserved === "rate_limited" ? "Lots of recipes are coming in right now." : "We couldn't read it right now.";
      commit(withReadFailed(list.current, id, `${why} You can type it in instead.`, { text: keptText }));
      return;
    }

    const read = await readForCollection(source, importId);
    if (read.recipes.length === 0) {
      onReadFailed(methodOf(source), "unreadable");
      commit(withReadFailed(list.current, id, READ_FAILED[source.kind], { photos: read.photos, text: keptText }));
      return;
    }
    const result = withRecipesRead(list.current, id, read.recipes, read.photos, newCollectionKey);
    commit(result.list);
    if (read.recipes.length > 1) setOpenId((open) => (open === id ? null : open));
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
    commit([...list.current, ...taken]);
    setOpenId(taken.length === 1 ? taken[0]!.id : null);
    return taken.length;
  }

  return {
    recipes,
    room: roomFor(recipes),
    reading: recipes.some((entry) => entry.status === "reading"),
    /** The first one with no name, or neither ingredients nor steps. */
    incomplete: recipes.find((entry) => entry.status === "ready" && !submissionFormComplete(entry.form)),
    message,
    openId,
    setOpenId,
    add,
    addReady,
    patch,
    remove: (id: string) => {
      remove(id);
      setMessage(null);
    },
    /** About to send: written down first, so a reload can't lose them. */
    keep,
    /** This one is stored: a reload doesn't bring it back. */
    delivered: (submissionKey: string) => {
      delivered.current.add(submissionKey);
      keep();
    },
    clear: () => {
      commit([]);
      setOpenId(null);
      setMessage(null);
    },
  };
}
