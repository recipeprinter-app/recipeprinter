"use client";

import Link from "next/link";
import { Component, useEffect, useState, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { BookIcon, PagesIcon, TemplateIcon } from "@/components/icons";
import { projectLabel, projectType } from "@/lib/myRecipes";
import { photoGridLayout } from "@/lib/photoGrid";
import { projectListTitle } from "@/lib/projectLibrary";
import { retryChunkLoad } from "@/lib/retryChunkLoad";
import { shortAgo } from "@/lib/savedAgo";
import type { CoverConfig, PrintProjectSettings, PrintProjectSummary } from "@/types/recipe";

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

/** What stands for a project with no photo to show. */
const TYPE_ICONS = { cookbook: BookIcon, cards: TemplateIcon, pages: PagesIcon };
function ProjectPhotos({ project, most }: { project: PrintProjectSummary; most?: number }) {
  const Icon = TYPE_ICONS[projectType(project)];
  return <TileArt urls={project.coverThumbs?.slice(0, most)} icon={<Icon size={24} />} />;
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

/** A cookbook's cover once what draws it is here; its photos if that can't be
    had, or the cover can't be drawn. `most` is how many photos have room. */
export function ProjectArt({ project, most }: { project: PrintProjectSummary; most?: number }) {
  const drawn = drawableCover(project);
  const wanted = drawn !== null;
  const [Cover, setCover] = useState<{ draw: ComponentType<CoverProps> } | "waiting" | "failed">("waiting");
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    retryChunkLoad(() => import("@/components/projects/BookCover")).then(
      ({ BookCover }) => current && setCover({ draw: BookCover }),
      () => current && setCover("failed"),
    );
    return () => {
      current = false;
    };
  }, [wanted]);
  const photos = <ProjectPhotos project={project} most={most} />;
  if (!drawn || Cover === "failed") return photos;
  if (Cover === "waiting") return null;
  return (
    <OrElse instead={photos}>
      <div aria-hidden inert className="project-tile__book">
        <Cover.draw {...drawn} />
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

/** Up to four photos filling the tile, or `icon` where none loads. */
export function TileArt({ urls, icon }: { urls?: readonly string[]; icon: ReactNode }) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const photos = [...new Set(urls ?? [])].filter((url) => lasts(url) && !failed.includes(url)).slice(0, 4);
  const { columns, firstSpans } = photoGridLayout(photos.length);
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
