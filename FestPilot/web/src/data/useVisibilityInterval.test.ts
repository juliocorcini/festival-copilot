/**
 * Tests for useVisibilityInterval — visibility-aware setInterval replacement.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useVisibilityInterval } from "./useVisibilityInterval";

describe("useVisibilityInterval", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls callback at interval when visible and enabled", () => {
    const fn = vi.fn();
    renderHook(() => useVisibilityInterval(fn, 1000, true));
    expect(fn).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(fn).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not call callback when disabled", () => {
    const fn = vi.fn();
    renderHook(() => useVisibilityInterval(fn, 1000, false));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(fn).not.toHaveBeenCalled();
  });

  it("stops ticking when tab becomes hidden", () => {
    const fn = vi.fn();
    renderHook(() => useVisibilityInterval(fn, 1000, true));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(fn).toHaveBeenCalledTimes(1);

    act(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => { vi.advanceTimersByTime(5000); });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("fires immediately on becoming visible again", () => {
    const fn = vi.fn();
    renderHook(() => useVisibilityInterval(fn, 1000, true));

    act(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    act(() => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("cleans up on unmount", () => {
    const fn = vi.fn();
    const { unmount } = renderHook(() => useVisibilityInterval(fn, 1000, true));
    unmount();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(fn).not.toHaveBeenCalled();
  });
});
