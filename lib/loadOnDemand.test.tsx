// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadOnDemand } from "@/lib/loadOnDemand";

function Dialog({ open }: { open: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  return open ? <input ref={field} aria-label="Link" value={typed} onChange={(event) => setTyped(event.target.value)} /> : null;
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>error page</p> : this.props.children;
  }
}

const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
let goIdle: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  const waiting: (() => void)[] = [];
  vi.stubGlobal("requestIdleCallback", (run: () => void) => waiting.push(run));
  vi.stubGlobal("cancelIdleCallback", (handle: number) => { waiting[handle - 1] = () => {}; });
  goIdle = () => waiting.splice(0).forEach((run) => run());
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a dialog loaded on demand", () => {
  it("waits for the page to be idle", async () => {
    const load = vi.fn(async (): Promise<ComponentType<{ open: boolean }>> => Dialog);
    const OnDemand = loadOnDemand(load);
    render(<OnDemand open={false} />);
    await settle();
    expect(load).not.toHaveBeenCalled();
    goIdle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("once here, opens and takes focus inside the press, as an imported one does", async () => {
    const OnDemand = loadOnDemand(async () => Dialog);
    function Page() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>Add</button><OnDemand open={open} /></>;
    }
    render(<Page />);
    goIdle();
    await settle();
    fireEvent.click(screen.getByText("Add"));
    // No await: an iPhone only opens the keyboard for a focus inside the press.
    expect(document.activeElement).toBe(screen.getByLabelText("Link"));
  });

  it("pressed before the page is idle, loads at once and says it is opening", async () => {
    let arrive: (component: typeof Dialog) => void = () => {};
    const OnDemand = loadOnDemand<{ open: boolean }>(() => new Promise((resolve) => { arrive = resolve; }));
    render(<OnDemand open />);
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(screen.getByRole("status").textContent).toContain("Opening");
    arrive(Dialog);
    await settle();
    expect(screen.getByLabelText("Link")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("forgets a background download that failed, and loads it on the press", async () => {
    const load = vi.fn<() => Promise<ComponentType<{ open: boolean }>>>()
      .mockRejectedValueOnce(new Error("Loading chunk 12 failed."))
      .mockResolvedValue(Dialog);
    const OnDemand = loadOnDemand(load);
    const { rerender } = render(<Boundary><OnDemand open={false} /></Boundary>);
    goIdle();
    await settle();
    expect(screen.queryByText("error page")).toBeNull();
    rerender(<Boundary><OnDemand open /></Boundary>);
    await settle();
    expect(screen.getByLabelText("Link")).toBeTruthy();
  });

  it("gives a press that can't be answered to the error page", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const OnDemand = loadOnDemand<{ open: boolean }>(async () => { throw new Error("broken module"); });
    render(<Boundary><OnDemand open /></Boundary>);
    await settle();
    expect(screen.getByText("error page")).toBeTruthy();
    quiet.mockRestore();
  });

  it("keeps what was typed while closed, as an imported one does", async () => {
    const OnDemand = loadOnDemand(async () => Dialog);
    const { rerender } = render(<OnDemand open />);
    await settle();
    fireEvent.change(screen.getByLabelText("Link"), { target: { value: "example.com" } });
    rerender(<OnDemand open={false} />);
    rerender(<OnDemand open />);
    expect((screen.getByLabelText("Link") as HTMLInputElement).value).toBe("example.com");
  });
});
