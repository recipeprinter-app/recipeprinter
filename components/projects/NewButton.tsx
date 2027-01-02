"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { BookIcon, ChevronDownIcon, ICON_SIZE, PlusIcon, RecipeIcon } from "@/components/icons";

/** "New", split as Print is: a press imports a recipe, and the arrow offers
    that or a cookbook (Amelia, 2027-01-02). */
export function NewButton({ onNewCookbook }: { onNewCookbook: () => void }) {
  const router = useRouter();
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const choices = [
    { label: "Recipe", icon: RecipeIcon, run: () => router.push("/") },
    { label: "Cookbook", icon: BookIcon, run: onNewCookbook },
  ];
  return (
    <span className="recipe-print-split">
      <Link href="/" className="btn btn-primary" aria-label="New recipe">
        <PlusIcon size={ICON_SIZE.md} />
        New
      </Link>
      <button
        ref={anchorRef}
        type="button"
        className="btn btn-primary"
        aria-label="New recipe or cookbook"
        title="New recipe or cookbook"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <ChevronDownIcon size={ICON_SIZE.sm} />
      </button>
      {open && (
        <AnchoredMenu anchorRef={anchorRef} onClose={() => setOpen(false)} label="New" align="end">
          {choices.map(({ label, icon: Icon, run }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              className="cp-menu__item"
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              <Icon size={ICON_SIZE.md} />
              {label}
            </button>
          ))}
        </AnchoredMenu>
      )}
    </span>
  );
}
