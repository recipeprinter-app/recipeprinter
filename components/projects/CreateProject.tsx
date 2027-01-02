"use client";

import { useRef, useState } from "react";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { BookIcon, ICON_SIZE, PagesIcon, PlusIcon, TemplateIcon } from "@/components/icons";
import { PROJECT_TYPE_NAMES, type ProjectType } from "@/lib/myRecipes";

/** What a new project can be, in the order offered everywhere. */
export const PROJECT_TYPES: Array<{ type: ProjectType; icon: typeof BookIcon }> = [
  { type: "cookbook", icon: BookIcon },
  { type: "cards", icon: TemplateIcon },
  { type: "pages", icon: PagesIcon },
];

/** "Create project": the tile after the projects. */
export function CreateProject({ onCreate }: { onCreate: (type: ProjectType) => void }) {
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const menu = open && (
    <AnchoredMenu anchorRef={anchorRef} onClose={() => setOpen(false)} label="Create project">
      {PROJECT_TYPES.map(({ type, icon: Icon }) => (
        <button
          key={type}
          type="button"
          role="menuitem"
          className="cp-menu__item"
          onClick={() => {
            setOpen(false);
            onCreate(type);
          }}
        >
          <Icon size={ICON_SIZE.md} />
          {PROJECT_TYPE_NAMES[type]}
        </button>
      ))}
    </AnchoredMenu>
  );
  const opens = { "aria-haspopup": "menu", "aria-expanded": open, onClick: () => setOpen((isOpen) => !isOpen) } as const;
  return (
    <div className="project-tile">
      <div className="project-tile__art">
        <div aria-hidden className="project-tile__photos project-tile__photos--none">
          <PlusIcon size={24} />
        </div>
      </div>
      <h3 className="project-tile__title">
        <button ref={anchorRef} type="button" className="project-tile__link" {...opens}>
          Create project
        </button>
      </h3>
      <p className="project-tile__meta">Cookbook, cards or pages</p>
      {menu}
    </div>
  );
}
