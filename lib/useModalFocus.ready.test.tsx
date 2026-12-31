// @vitest-environment jsdom
import { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Dialog } from "@/components/Dialog";

/**
 * A dialog answers Escape from the moment it is on the page. It used to start
 * listening a step after it was drawn, and on a slow device a press in between
 * was lost (a cookbook's welcome stayed up, 2026-12-30). React's test helpers
 * run both steps together and hide that, so this renders without them.
 */
let root: Root;
let host: HTMLElement;
const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const before = scope.IS_REACT_ACT_ENVIRONMENT;

beforeEach(() => {
  scope.IS_REACT_ACT_ENVIRONMENT = false;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  root.unmount();
  await new Promise((done) => setTimeout(done, 20));
  host.remove();
  scope.IS_REACT_ACT_ENVIRONMENT = before;
});

it.each([{ portal: false }, { portal: true }])("Escape works as soon as the dialog appears (portal: $portal)", async ({ portal }) => {
  const onClose = vi.fn();
  let show = () => {};
  function Page() {
    const [open, setOpen] = useState(false);
    show = () => setOpen(true);
    return open ? <Dialog label="Welcome" onClose={onClose} portal={portal}><button>Start</button></Dialog> : null;
  }
  root.render(<Page />);
  await new Promise((done) => setTimeout(done, 20));

  const appeared = new Promise<void>((done) => {
    const watch = new MutationObserver(() => {
      if (!document.querySelector("[role=dialog]")) return;
      watch.disconnect();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      done();
    });
    watch.observe(document.body, { childList: true, subtree: true });
  });
  show();
  await appeared;
  expect(onClose).toHaveBeenCalledOnce();
});
