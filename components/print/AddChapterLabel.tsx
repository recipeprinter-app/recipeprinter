"use client";

import { StudioCrown } from "@/components/print/StudioFieldGate";
import { useBookKindWords } from "@/lib/bookKind";

/** "Add chapter" (a binder's "Add section") with its Studio crown. */
export function AddChapterLabel() {
  const { say } = useBookKindWords();
  return (
    <>
      <span>{say("Add chapter")}</span> <StudioCrown tool="chapters" tooltip={say("Chapters are part of Studio")} />
    </>
  );
}
