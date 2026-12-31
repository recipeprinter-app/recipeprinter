"use client";

/**
 * The book's chapters with their recipes in them, and the write-back that
 * keeps a recipe no chapter names (a new one) in the saved book.
 */
import { useEffect, useMemo } from "react";
import { buildSections, type useProjectMeta } from "@/lib/project";
import type { QueueItem } from "@/types/recipe";

type ProjectMetaStore = Pick<ReturnType<typeof useProjectMeta>, "meta" | "syncSections">;

export function useBookSections(items: QueueItem[] | null, { meta, syncSections }: ProjectMetaStore) {
  const sections = useMemo(() => buildSections(items ?? [], meta), [items, meta]);
  useEffect(() => {
    if (items) syncSections(sections, meta.sections);
    // Only re-run when the computed sections actually change shape; syncSections
    // itself is a stable no-op once meta already reflects `sections`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections]);
  return sections;
}
