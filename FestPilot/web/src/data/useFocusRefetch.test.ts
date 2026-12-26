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

  // ═══════════════════════════════════════════════════════════════
  // GAP-D staleness proofs (15s–72.5s): 7 timing tests that prove
  // the stale guard works at every polling interval in the system
  // ═══════════════════════════════════════════════════════════════

  it("staleness proof: safety (15s) — fires at 15.001s, skips at 14.999s", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 15_000));

    // Trigger + mark
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1);
    act(() => result.current.markFetched());

    // 14.999s — still fresh
    vi.advanceTimersByTime(14_999);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1);

    // 15.001s — stale, fires
    vi.advanceTimersByTime(2);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("staleness proof: presence (30s) — fires at 30.001s, skips at 29.999s", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 30_000));

    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    vi.advanceTimersByTime(29_999);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("staleness proof: events/points (60s) — fires at 60.001s, skips at 59.999s", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 60_000));

    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    vi.advanceTimersByTime(59_999);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("staleness proof: 72.5s upper bound — skips at 72.499s, fires at 72.500s", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 72_500));

    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    // 72.499s — still fresh (< staleMs)
    vi.advanceTimersByTime(72_499);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1);

    // 72.500s — exactly at boundary: 72500 < 72500 is FALSE → stale, fires
    vi.advanceTimersByTime(1);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("staleness proof: immediate callback on enable (focus right after enable)", () => {
    setVisible("visible");
    const cb = vi.fn();

    // Start disabled
    const { rerender } = renderHook(
      ({ enabled }) => useFocusRefetch(cb, enabled, 10_000),
      { initialProps: { enabled: false } },
    );

    // Enable → focus should fire immediately (no prior markFetched)
    rerender({ enabled: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("staleness proof: enable resets stale guard even with recent markFetched", () => {
    setVisible("visible");
    const cb = vi.fn();

    const { result, rerender } = renderHook(
      ({ enabled }) => useFocusRefetch(cb, enabled, 10_000),
      { initialProps: { enabled: true } },
    );

    // Fetch, mark, confirm stale guard active
    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1); // stale guard suppressed

    // Disable → re-enable (simulates switching groups)
    rerender({ enabled: false });
    rerender({ enabled: true });

    // Focus should fire immediately — stale guard was reset by enable transition
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("staleness proof: immediate on reconnect (window focus after background)", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 10_000));

    // Initial fetch
    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    // Simulate long background (> staleMs)
    vi.advanceTimersByTime(60_000);

    // Come back — stale, fires immediately
    window.dispatchEvent(new Event("focus"));
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("reconnect (online event): fires immediately even within staleMs", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 60_000));

    // Fetch and mark (stale guard active for 60s)
    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    // 5s later — well within stale window
    vi.advanceTimersByTime(5_000);

    // Focus would be suppressed by stale guard...
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(1); // suppressed

    // ...but online event ALWAYS fires (network data changed while offline)
    window.dispatchEvent(new Event("online"));
    expect(cb).toHaveBeenCalledTimes(2); // reconnect bypassed stale guard
  });

  it("reconnect resets stale guard so next focus also fires", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result } = renderHook(() => useFocusRefetch(cb, true, 60_000));

    // Fetch, mark (60s stale window)
    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    // Online event resets stale guard
    vi.advanceTimersByTime(2_000);
    window.dispatchEvent(new Event("online"));
    expect(cb).toHaveBeenCalledTimes(2);

    // Immediate focus after reconnect also fires (stale guard was reset to 0)
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cb).toHaveBeenCalledTimes(3);
  });

  it("reconnect does NOT fire when disabled", () => {
    setVisible("visible");
    const cb = vi.fn();
    renderHook(() => useFocusRefetch(cb, false, 10_000));

    window.dispatchEvent(new Event("online"));
    expect(cb).not.toHaveBeenCalled();
  });

  it("staleness proof: revocation on unmount (no callback after destroy)", () => {
    setVisible("visible");
    const cb = vi.fn();
    const { result, unmount } = renderHook(() => useFocusRefetch(cb, true, 10_000));

    // Fetch once
    document.dispatchEvent(new Event("visibilitychange"));
    act(() => result.current.markFetched());

    // Unmount = revocation
    unmount();

    // Advance past staleMs
    vi.advanceTimersByTime(20_000);

    // Focus/reconnect after unmount — MUST NOT fire
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
    expect(cb).toHaveBeenCalledTimes(1); // only the first one
  });
});
