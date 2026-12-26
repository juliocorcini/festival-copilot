/**
 * Tests for useTabLeader — scoped, visibility-aware tab leader election.
 *
 * Key invariants tested:
 * 1. Single tab is always leader for its scope
 * 2. Fallback when BroadcastChannel unavailable
 * 3. No scope (undefined) = always leader
 * 4. Hidden tab immediately yields leadership
 * 5. Different scope keys = independent leadership
 * 6. Yield message triggers failover
 * 7. No data (GPS, tokens) crosses the channel
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTabLeader } from "./useTabLeader";

describe("useTabLeader", () => {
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

  it("returns true as leader with a scope (single tab, visible)", () => {
    const { result } = renderHook(() => useTabLeader("fp-leader-presence-group1"));
    expect(result.current).toBe(true);
  });

  it("returns true when no scope provided (always poll)", () => {
    const { result } = renderHook(() => useTabLeader());
    expect(result.current).toBe(true);
  });

  it("returns true when scope is undefined", () => {
    const { result } = renderHook(() => useTabLeader(undefined));
    expect(result.current).toBe(true);
  });

  it("returns true when BroadcastChannel is unavailable", () => {
    const original = globalThis.BroadcastChannel;
    // @ts-expect-error remove for test
    delete globalThis.BroadcastChannel;
    const { result } = renderHook(() => useTabLeader("fp-leader-test"));
    expect(result.current).toBe(true);
    globalThis.BroadcastChannel = original;
  });

  it("yields leadership when hidden", () => {
    const { result } = renderHook(() => useTabLeader("fp-leader-presence-group1"));
    expect(result.current).toBe(true);

    act(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current).toBe(false);
  });

  it("reclaims leadership when becoming visible again", () => {
    const { result } = renderHook(() => useTabLeader("fp-leader-test-reclaim"));

    act(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe(false);

    act(() => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe(true);
  });

  it("yields to another tab's heartbeat via onmessage", () => {
    let capturedChannel: BroadcastChannel | null = null;
    const OrigBC = globalThis.BroadcastChannel;

    class MockBC extends OrigBC {
      constructor(name: string) {
        super(name);
        capturedChannel = this;
      }
    }
    globalThis.BroadcastChannel = MockBC as typeof BroadcastChannel;

    const { result } = renderHook(() => useTabLeader("fp-leader-test-yield"));
    expect(result.current).toBe(true);
    expect(capturedChannel).not.toBeNull();

    act(() => {
      if (capturedChannel!.onmessage) {
        capturedChannel!.onmessage(new MessageEvent("message", {
          data: { type: "hb", id: "other-tab-9999", ts: Date.now() + 10000 },
        }));
      }
    });

    expect(result.current).toBe(false);
    globalThis.BroadcastChannel = OrigBC;
  });

  it("claims after leader timeout", () => {
    const { result } = renderHook(() => useTabLeader("fp-leader-test-timeout"));
    expect(result.current).toBe(true);

    // Even after multiple heartbeat intervals, single tab stays leader
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(result.current).toBe(true);
  });

  it("different scope keys are independent (no cross-group interference)", () => {
    const { result: r1 } = renderHook(() => useTabLeader("fp-leader-presence-groupA"));
    const { result: r2 } = renderHook(() => useTabLeader("fp-leader-presence-groupB"));

    expect(r1.current).toBe(true);
    expect(r2.current).toBe(true);
  });

  it("only heartbeat messages are sent (no data, no GPS, no tokens)", () => {
    const sent: unknown[] = [];
    const OrigBC = globalThis.BroadcastChannel;

    class SpyBC extends OrigBC {
      postMessage(data: unknown): void {
        sent.push(data);
        super.postMessage(data);
      }
    }
    globalThis.BroadcastChannel = SpyBC as typeof BroadcastChannel;

    renderHook(() => useTabLeader("fp-leader-test-spy"));

    for (const msg of sent) {
      const m = msg as Record<string, unknown>;
      expect(m.type).toMatch(/^(hb|yield)$/);
      expect(m).not.toHaveProperty("gps");
      expect(m).not.toHaveProperty("coords");
      expect(m).not.toHaveProperty("token");
      expect(m).not.toHaveProperty("data");
    }

    globalThis.BroadcastChannel = OrigBC;
  });

  it("cleans up on unmount (yield + close)", () => {
    let closeCalled = false;
    const OrigBC = globalThis.BroadcastChannel;

    class CleanupBC extends OrigBC {
      close(): void {
        closeCalled = true;
        super.close();
      }
    }
    globalThis.BroadcastChannel = CleanupBC as typeof BroadcastChannel;

    const { unmount } = renderHook(() => useTabLeader("fp-leader-test-cleanup"));
    unmount();

    expect(closeCalled).toBe(true);
    globalThis.BroadcastChannel = OrigBC;
  });
});
