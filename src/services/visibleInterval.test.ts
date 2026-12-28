import { expect, it, vi } from "vitest";
import { visibleInterval } from "./visibleInterval";

it("pauses polling while hidden, refreshes on return and cleans up", () => {
  vi.useFakeTimers();
  const page = Object.assign(new EventTarget(), { hidden: true });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", globalThis);
  try {
    const refresh = vi.fn();
    const stop = visibleInterval(refresh, 3000);
    const toggle = () => {
      page.hidden = !page.hidden;
      page.dispatchEvent(new Event("visibilitychange"));
    };
    vi.advanceTimersByTime(6000);
    expect(refresh).not.toHaveBeenCalled();
    toggle();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    toggle();
    vi.advanceTimersByTime(9000);
    expect(refresh).toHaveBeenCalledTimes(2);
    toggle();
    stop();
    toggle();
    toggle();
    vi.advanceTimersByTime(6000);
    expect(refresh).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
