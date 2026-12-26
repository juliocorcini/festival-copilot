import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useVisibilityInterval } from "./useVisibilityInterval";

describe("useVisibilityInterval", () => {
  let origVisibilityState: string;

  beforeEach(() => {
    origVisibilityState = document.visibilityState;
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", {
      value: origVisibilityState,
      configurable: true,
    });
  });

  function setVisible(state: "visible" | "hidden") {
    Object.defineProperty(document, "visibilityState", {
      value: state,
      configurable: true,
    });
  }

  it("fires callback immediately on enable when tab is visible", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useVisibilityInterval(cb, 30_000, true));
    // Must fire immediately — not wait 30s for the first tick
    expect(cb).toHaveBeenCalledOnce();
  });

  it("does NOT fire callback on enable when tab is hidden", () => {
    setVisible("hidden");
    const cb = vi.fn();
    renderHook(() => useVisibilityInterval(cb, 30_000, true));
    expect(cb).not.toHaveBeenCalled();
  });

  it("does NOT fire when disabled", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useVisibilityInterval(cb, 30_000, false));
    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(cb).not.toHaveBeenCalled();
  });

  it("fires callback on visibility change hidden→visible (catch-up)", () => {
    setVisible("hidden");
    const cb = vi.fn();
    renderHook(() => useVisibilityInterval(cb, 30_000, true));
    expect(cb).not.toHaveBeenCalled();

    // Tab becomes visible — catch-up fire
    setVisible("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledOnce();
  });

  it("interval ticks at the specified interval", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useVisibilityInterval(cb, 15_000, true));
    expect(cb).toHaveBeenCalledTimes(1); // immediate on enable

    vi.advanceTimersByTime(15_000);
    expect(cb).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(15_000);
    expect(cb).toHaveBeenCalledTimes(3);
  });

  it("stops ticking when tab goes hidden", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useVisibilityInterval(cb, 15_000, true));
    expect(cb).toHaveBeenCalledTimes(1);

    // Hide tab
    setVisible("hidden");
    document.dispatchEvent(new Event("visibilitychange"));

    // Advance past several intervals — no ticks
    vi.advanceTimersByTime(60_000);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("fires immediately on enable transition (disabled→enabled, visible tab)", () => {
    setVisible("visible");
    const cb = vi.fn();

    const { rerender } = renderHook(
      ({ enabled }) => useVisibilityInterval(cb, 60_000, enabled),
      { initialProps: { enabled: false } },
    );
    expect(cb).not.toHaveBeenCalled();

    // Enable — callback must fire immediately
    rerender({ enabled: true });
    expect(cb).toHaveBeenCalledOnce();
  });

  it("cleans up interval on unmount", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { unmount } = renderHook(() => useVisibilityInterval(cb, 15_000, true));
    expect(cb).toHaveBeenCalledTimes(1);

    unmount();
    vi.advanceTimersByTime(60_000);
    expect(cb).toHaveBeenCalledTimes(1); // no more ticks
  });

  it("cleans up interval on disable", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { rerender } = renderHook(
      ({ enabled }) => useVisibilityInterval(cb, 15_000, enabled),
      { initialProps: { enabled: true } },
    );
    expect(cb).toHaveBeenCalledTimes(1);

    rerender({ enabled: false });
    vi.advanceTimersByTime(60_000);
    expect(cb).toHaveBeenCalledTimes(1); // stopped
  });
});
