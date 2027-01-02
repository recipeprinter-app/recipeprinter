"use client";

import Link from "next/link";
import { Component, useContext, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { BookIcon, TemplateIcon } from "@/components/icons";
import { ProjectContents } from "@/components/projects/ProjectContents";
import { projectLabel } from "@/lib/myRecipes";
import { photoGridLayout } from "@/lib/photoGrid";
import { projectListTitle } from "@/lib/projectLibrary";
import { retryChunkLoad } from "@/lib/retryChunkLoad";
import { shortAgo } from "@/lib/savedAgo";
import type { CoverConfig, PrintProject, PrintProjectSettings, PrintProjectSummary } from "@/types/recipe";

/** "24 recipes · Edited 2 days ago", on one line: a phone's narrow tile leaves
    "Edited" to be read aloud when a count comes first. `count` is left out for
    one recipe on its own. */
export function TileFacts({ count, project }: { count?: number; project: Pick<PrintProjectSummary, "updatedAt" | "createdAt"> }) {
  const at = Number(project.updatedAt || project.createdAt);
  const ago = at > 0 && shortAgo(at);
  const counted = count !== undefined;
  return (
    <>
      {counted && `${count} recipe${count === 1 ? "" : "s"}`}
      {counted && ago && " · "}
      {ago && (
        <span>
          <span className={counted ? "max-sm:sr-only" : undefined}>Edited </span>
          {ago}
        </span>
      )}
    </>
  );
}

/**
 * A saved project, small: its photos, or a cookbook's own cover, its name and
 * a line about it (Amelia, 2027-01-01). The one look for a project, on /projects and
 * under the home page's import box. Goes in a `.project-tiles` list.
 */
export function ProjectTile({
  project,
  href,
  onOpen,
  opening = false,
  showType = false,
  actions,
  children,
}: {
  project: PrintProjectSummary;
  href: string;
  onOpen?: (event: MouseEvent) => void;
  opening?: boolean;
  /** Says what it makes, in a list that holds cookbooks and recipes. */
  showType?: boolean;
  /** A button over the corner of the picture. */
  actions?: ReactNode;
  /** The lines under its name. */
  children?: ReactNode;
}) {
  return (
    <Tile
      title={projectListTitle(project)}
      href={href}
      onClick={onOpen}
      busy={opening}
      art={<ProjectArt project={project} />}
      corner={
        <>
          {showType && <span className="project-tile__type">{projectLabel(project)}</span>}
          {actions && <div className="project-tile__actions">{actions}</div>}
        </>
      }
    >
      {opening ? <span>Opening…</span> : children}
    </Tile>
  );
}

type CoverProps = { cover: CoverConfig; settings: PrintProjectSettings };

/** A photo picked from this device is only an address that ended with its page. */
const lasts = (url: string | undefined) => Boolean(url) && !url!.startsWith("blob:");

/** The cover to draw, without photos that can't load. Nothing for a book
    without one, or whose cover is an image that is gone. */
function drawableCover({ kind, cover, settings }: PrintProjectSummary): CoverProps | null {
  if (kind === "printProject" || !cover || !settings?.template) return null;
  if (cover.pageType === "image" && !lasts(cover.pageImageUrl)) return null;
  return {
    cover: {
      ...cover,
      imageUrl: lasts(cover.imageUrl) ? cover.imageUrl : undefined,
      gridImages: cover.gridImages?.filter(lasts),
    },
    settings: settings as PrintProjectSettings,
  };
}

/** What draws a project's pages, once asked for and here. */
function usePageArt(wanted: boolean) {
  const [art, setArt] = useState<typeof import("@/components/projects/BookCover") | "waiting" | "failed">("waiting");
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    retryChunkLoad(() => import("@/components/projects/BookCover")).then(
      (module) => current && setArt(module),
      () => current && setArt("failed"),
    );
    return () => {
      current = false;
    };
  }, [wanted]);
  return art;
}

/** A project's picture (Amelia, 2027-01-02): a cookbook's own cover, recipe
    cards' photos, and for either without one, its first recipe as it prints.
    `most` is how many photos have room. */
export function ProjectArt({ project, most }: { project: PrintProjectSummary; most?: number }) {
  const drawn = drawableCover(project);
  const art = usePageArt(drawn !== null);
  const Icon = project.kind === "printProject" ? TemplateIcon : BookIcon;
  const urls = project.coverThumbs?.slice(0, most);
  const icon = <Icon size={24} />;
  if (!drawn) {
    return project.kind === "printProject" ? (
      <TileArt urls={urls} none={<FirstRecipe project={project} instead={<TileArt icon={icon} />} />} />
    ) : (
      <FirstRecipe project={project} instead={<TileArt urls={urls} icon={icon} />} />
    );
  }
  const photos = <TileArt urls={urls} icon={icon} />;
  if (art === "failed") return photos;
  if (art === "waiting") return null;
  return (
    <OrElse instead={photos}>
      <div aria-hidden inert className="project-tile__book">
        <art.BookCover {...drawn} />
      </div>
    </OrElse>
  );
}

/** Its first recipe as it prints, or `instead` when that can't be had. */
function FirstRecipe({ project, instead }: { project: PrintProjectSummary; instead: ReactNode }) {
  const read = useContext(ProjectContents);
  const [full, setFull] = useState<PrintProject | null | undefined>(undefined);
  const { id, updatedAt } = project;
  useEffect(() => {
    let current = true;
    Promise.resolve(read(project)).then(
      (found) => current && setFull((held) => found ?? (found === null ? null : held)),
      () => current && setFull(null),
    );
    return () => {
      current = false;
    };
    // A list's own entry is a new object on every read of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, id, updatedAt]);
  const item = full?.sections.flatMap(({ items }) => items).find((entry) => entry.recipe && !entry.pageKind);
  const art = usePageArt(Boolean(item));
  if (full === undefined) return null;
  if (!item || !full?.settings || art === "failed") return instead;
  if (art === "waiting") return null;
  return (
    <OrElse instead={instead}>
      <div aria-hidden inert className="project-tile__book project-tile__book--recipe">
        <art.RecipePage item={item} settings={full.settings} cookbook={full.kind !== "printProject"} />
      </div>
    </OrElse>
  );
}

/** One cover that can't be drawn shows its photos, not an error page. */
class OrElse extends Component<{ instead: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}

/** The tile itself. All of it opens `href`, and only the name is the link. */
export function Tile({
  title,
  href,
  onClick,
  busy = false,
  art,
  corner,
  children,
}: {
  title: string;
  href: string;
  onClick?: (event: MouseEvent) => void;
  busy?: boolean;
  art: ReactNode;
  corner?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="project-tile">
      <div className="project-tile__art">{art}</div>
      {corner}
      <h3 className="project-tile__title">
        <Link href={href} prefetch={false} className="project-tile__link" aria-busy={busy || undefined} onClick={onClick}>
          {title}
        </Link>
      </h3>
      <div className="project-tile__meta">{children}</div>
    </div>
  );
}

/** Up to four photos filling the tile. Where none loads, `none` in their place,
    or `icon` on a plain tile. */
export function TileArt({ urls, icon, none }: { urls?: readonly string[]; icon?: ReactNode; none?: ReactNode }) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const photos = [...new Set(urls ?? [])].filter((url) => lasts(url) && !failed.includes(url)).slice(0, 4);
  const { columns, firstSpans } = photoGridLayout(photos.length);
  if (photos.length === 0 && none) return none;
  return (
    <div
      aria-hidden
      className={photos.length > 0 ? "project-tile__photos" : "project-tile__photos project-tile__photos--none"}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {photos.map((url, at) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={url}
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={firstSpans && at === 0 ? "col-span-full" : undefined}
          onError={() => setFailed((current) => [...current, url])}
        />
      ))}
      {photos.length === 0 && icon}
    </div>
  );
}
