import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useFocusRefetch } from "./useFocusRefetch";

describe("useFocusRefetch", () => {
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

  it("fires callback on focus when tab is visible", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useFocusRefetch(cb, true));

    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledOnce();
  });

  it("does NOT fire when tab is hidden", () => {
    setVisible("hidden");
    const cb = vi.fn();
    renderHook(() => useFocusRefetch(cb, true));

    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).not.toHaveBeenCalled();
  });

  it("does NOT fire when disabled", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useFocusRefetch(cb, false));

    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).not.toHaveBeenCalled();
  });

  it("stale guard: skips if markFetched was called within staleMs", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 10_000));

    // First focus fires normally
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledOnce();

    // Mark a fetch as just completed
    act(() => result.current.markFetched());

    // Second focus within 10s is skipped
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledOnce(); // still 1

    // Advance past stale window
    vi.advanceTimersByTime(10_001);

    // Third focus fires again
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("stale guard: does NOT skip first focus (no prior fetch)", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useFocusRefetch(cb, true, 5_000));

    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledOnce();
  });

  it("markFetched is stable across renders", () => {
    const cb = vi.fn();
    const { result, rerender } = renderHook(() => useFocusRefetch(cb, true));
    const first = result.current.markFetched;
    rerender();
    expect(result.current.markFetched).toBe(first);
  });

  it("cleans up listeners on unmount", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { unmount } = renderHook(() => useFocusRefetch(cb, true));

    unmount();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).not.toHaveBeenCalled();
  });

  it("responds to focus window event", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useFocusRefetch(cb, true));

    window.dispatchEvent(new Event("focus"));
    expect(cb).toHaveBeenCalledOnce();
  });
});
