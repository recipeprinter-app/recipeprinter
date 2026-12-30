/**
 * `lib/savedWorkReturn.ts`, fetched when there is something to tell it: /print's
 * first load has no room for code that only counts. Calls land in order. One
 * that can't be fetched (a tab older than the last deploy) goes uncounted.
 */
type Return = typeof import("./savedWorkReturn");
const tell = (what: (saved: Return) => void) => void import("./savedWorkReturn").then(what, () => {});

export const noteWorkOnPage = (work: Parameters<Return["noteWorkOnPage"]>[0]) => tell((saved) => saved.noteWorkOnPage(work));
export const noteReturnedRecipeEdited = (id: string) => tell((saved) => saved.noteReturnedRecipeEdited(id));
