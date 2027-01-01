"use client";

import Link from "next/link";
import { useState, type MouseEvent, type ReactNode } from "react";
import { Badge } from "@/components/Controls";
import { BookIcon } from "@/components/icons";
import { photoGridLayout } from "@/lib/photoGrid";
import { projectListTitle } from "@/lib/projectLibrary";
import type { PrintProjectSummary } from "@/types/recipe";

/**
 * A saved project, small: its photos on a quiet ground, its name and a line
 * about it (Amelia, 2027-01-01). The one look for a project, on /projects and
 * under the home page's import box. Goes in a `.project-tiles` list.
 */
export function ProjectTile({
  project,
  href,
  onOpen,
  opening = false,
  kindBadge = false,
  actions,
  children,
}: {
  project: PrintProjectSummary;
  href: string;
  onOpen?: (event: MouseEvent) => void;
  opening?: boolean;
  /** Says whether it's a cookbook or recipe cards, in a list that holds both. */
  kindBadge?: boolean;
  /** A button over the corner of the picture. */
  actions?: ReactNode;
  /** The lines under its name. */
  children?: ReactNode;
}) {
  const cookbook = project.kind !== "printProject";
  return (
    <Tile
      title={projectListTitle(project)}
      href={href}
      onClick={onOpen}
      busy={opening}
      art={<TileArt urls={project.coverThumbs} shape={cookbook ? "book" : "cards"} />}
      corner={
        <>
          {kindBadge && <Badge className="project-tile__badge">{cookbook ? "Cookbook" : "Recipe cards"}</Badge>}
          {actions && <div className="project-tile__actions">{actions}</div>}
        </>
      }
    >
      {opening ? <span>Opening…</span> : children}
    </Tile>
  );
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

/** A book standing up with its first photo, cards lying down with up to four,
    or `icon` where no photo loads: a photo picked from this device is only an
    address that ended with its page. */
export function TileArt({
  urls,
  shape,
  icon = <BookIcon size={24} />,
}: {
  urls?: readonly string[];
  shape: "book" | "cards";
  icon?: ReactNode;
}) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const good = [...new Set(urls ?? [])].filter((url) => !url.startsWith("blob:") && !failed.includes(url));
  const photos = good.slice(0, shape === "book" ? 1 : 4);
  const { columns, firstSpans } = photoGridLayout(photos.length);
  return (
    <div
      aria-hidden
      // Whole names: the build drops a style whose class it can't find written out.
      className={`project-tile__sheet ${shape === "book" ? "project-tile__sheet--book" : "project-tile__sheet--cards"}`}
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
