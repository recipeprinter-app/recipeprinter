import { PageLoading } from "@/components/PageLoading";

/** Both lists, as the page's title names them, with neither open yet. */
export default function Loading() {
  return (
    <PageLoading
      title={
        <>
          <span className="sr-only">Projects</span>
          <span aria-hidden className="segmented-control segmented-control--title">
            <span className="segmented-control__option">Recipes</span>
            <span className="segmented-control__option">Projects</span>
          </span>
        </>
      }
    />
  );
}
