/**
 * Tests for useTabLeader — tab leader election via BroadcastChannel.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTabLeader } from "./useTabLeader";

describe("useTabLeader", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns true as leader by default (single tab)", () => {
    const { result } = renderHook(() => useTabLeader());
    expect(result.current).toBe(true);
  });

  it("returns true when BroadcastChannel is unavailable", () => {
    const original = globalThis.BroadcastChannel;
    // @ts-expect-error remove for test
    delete globalThis.BroadcastChannel;
    const { result } = renderHook(() => useTabLeader());
    expect(result.current).toBe(true);
    globalThis.BroadcastChannel = original;
  });

  it("yields leadership when another tab's heartbeat arrives via onmessage", () => {
    // jsdom BroadcastChannel doesn't propagate between instances in same thread,
    // so we simulate the message delivery directly on the channel's onmessage.
    let capturedChannel: BroadcastChannel | null = null;
    const OrigBC = globalThis.BroadcastChannel;

    class MockBC extends OrigBC {
      constructor(name: string) {
        super(name);
        capturedChannel = this;
      }
    }
    globalThis.BroadcastChannel = MockBC as typeof BroadcastChannel;

    const { result } = renderHook(() => useTabLeader());
    expect(result.current).toBe(true);
    expect(capturedChannel).not.toBeNull();

    act(() => {
      if (capturedChannel!.onmessage) {
        capturedChannel!.onmessage(new MessageEvent("message", {
          data: { type: "heartbeat", tabId: "other-tab-9999", ts: Date.now() + 10000 },
        }));
      }
    });

    expect(result.current).toBe(false);

    globalThis.BroadcastChannel = OrigBC;
  });

  it("reclaims leadership after timeout", () => {
    const { result } = renderHook(() => useTabLeader());
    expect(result.current).toBe(true);

    act(() => { vi.advanceTimersByTime(15_000); });
    expect(result.current).toBe(true);
  });
});
