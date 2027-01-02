/**
 * "Pick up where you left off" before it's known: its heading, and an outline for each
 * tile it had last time. In the page's HTML for everyone, and shown only where
 * `<html data-saved-tiles>` says so (lib/savedWorkPlace.ts).
 */
export function SavedWorkWaiting({ covers = false }: { covers?: boolean }) {
  return (
    <div aria-hidden className="saved-work saved-work--waiting">
      <div className="saved-work__head">
        <p className="text-cp-h2 font-extrabold tracking-[-0.02em]">Pick up where you left off</p>
      </div>
      <div className={`project-tiles project-tiles--row${covers ? " project-tiles--covers" : ""}`}>
        {[1, 2, 3, 4].map((tile) => (
          <div key={tile} className="project-tile">
            <div className="project-tile__art" />
            <p className="project-tile__title"><span className="saved-work__line w-3/5" /></p>
            <p className="project-tile__meta"><span className="saved-work__line w-2/5" /></p>
          </div>
        ))}
      </div>
    </div>
  );
}
