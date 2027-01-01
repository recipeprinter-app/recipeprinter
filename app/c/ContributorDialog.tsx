import type { ReactNode } from "react";
import { Dialog } from "@/components/Dialog";
import { ICON_SIZE, XIcon } from "@/components/icons";

/** The contributor page's window: adding another recipe, or looking one over. */
export function ContributorDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  /** False keeps it open. */
  onClose: () => false | void;
  children: ReactNode;
}) {
  return (
    <Dialog
      onClose={onClose}
      labelledBy="guest-recipe-title"
      className="sheet-scrim"
      panelClassName="sheet sheet--md sheet--pins"
      portal
    >
      <div className="flex items-center justify-between gap-cp-3">
        <h2 id="guest-recipe-title" className="min-w-0 break-words text-cp-dialog-title font-bold tracking-tight">
          {title}
        </h2>
        <button type="button" className="icon-close-btn -mr-cp-2 shrink-0" onClick={() => onClose()} aria-label="Close">
          <XIcon size={ICON_SIZE.md} />
        </button>
      </div>
      {children}
    </Dialog>
  );
}
