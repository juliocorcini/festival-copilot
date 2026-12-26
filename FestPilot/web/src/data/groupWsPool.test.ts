/**
 * Tests for the shared WebSocket pool in groups.ts.
 *
 * Since the pool is module-internal, we test via useGroupLive's observable
 * behavior: multiple mounts should share one WS, and "changed" messages
 * should be debounced by ~1s before reaching listeners.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useGroupLive } from "./groups";

type WsHandler = { onmessage?: (ev: MessageEvent) => void; onclose?: () => void };

let wsInstances: WsHandler[];
let origWebSocket: typeof WebSocket;

beforeEach(() => {
  wsInstances = [];
  origWebSocket = globalThis.WebSocket;

  globalThis.WebSocket = vi.fn((url: string) => {
    const instance: WsHandler & {
      close: ReturnType<typeof vi.fn>;
      url: string;
      readyState: number;
    } = {
      url,
      readyState: 1,
      close: vi.fn(),
    };
    wsInstances.push(instance);
    return instance;
  }) as unknown as typeof WebSocket;

  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  globalThis.WebSocket = origWebSocket;
  vi.useRealTimers();
});

function fireChanged(wsIndex = 0) {
  const ws = wsInstances[wsIndex];
  if (ws?.onmessage) {
    ws.onmessage(new MessageEvent("message", { data: "changed" }));
  }
}

describe("shared WS pool (useGroupLive)", () => {
  it("shares one WS for the same groupId across multiple hooks", () => {
    const cb1 = vi.fn();
    const cb2 = vi.fn();

    renderHook(() => useGroupLive("group-1", cb1));
    renderHook(() => useGroupLive("group-1", cb2));

    // Should have created only ONE WebSocket, not two
    expect(wsInstances.length).toBe(1);
  });

  it("creates separate WS for different groupIds", () => {
    const cb1 = vi.fn();
    const cb2 = vi.fn();

    renderHook(() => useGroupLive("group-1", cb1));
    renderHook(() => useGroupLive("group-2", cb2));

    expect(wsInstances.length).toBe(2);
  });

  it("debounces 'changed' by ~1s before notifying listeners", () => {
    const cb = vi.fn();
    renderHook(() => useGroupLive("group-1", cb));

    fireChanged(0);

    // Immediately after: not yet notified (debounce pending)
    expect(cb).not.toHaveBeenCalled();

    // After 1s debounce
    act(() => vi.advanceTimersByTime(1_000));
    expect(cb).toHaveBeenCalledOnce();
  });

  it("debounce resets on rapid 'changed' messages", () => {
    const cb = vi.fn();
    renderHook(() => useGroupLive("group-1", cb));

    fireChanged(0);
    act(() => vi.advanceTimersByTime(500));

    // Another "changed" arrives before debounce fires
    fireChanged(0);
    act(() => vi.advanceTimersByTime(500));

    // Still not fired (debounce reset)
    expect(cb).not.toHaveBeenCalled();

    // 1s after the LAST "changed"
    act(() => vi.advanceTimersByTime(500));
    expect(cb).toHaveBeenCalledOnce();
  });

  it("notifies all listeners on a shared WS", () => {
    const cb1 = vi.fn();
    const cb2 = vi.fn();

    renderHook(() => useGroupLive("group-1", cb1));
    renderHook(() => useGroupLive("group-1", cb2));

    fireChanged(0);
    act(() => vi.advanceTimersByTime(1_000));

    expect(cb1).toHaveBeenCalledOnce();
    expect(cb2).toHaveBeenCalledOnce();
  });

  it("closes WS when all listeners unmount", () => {
    const cb1 = vi.fn();
    const cb2 = vi.fn();

    const { unmount: u1 } = renderHook(() => useGroupLive("group-1", cb1));
    const { unmount: u2 } = renderHook(() => useGroupLive("group-1", cb2));

    expect(wsInstances[0]?.close).not.toHaveBeenCalled();

    u1();
    // Still one listener — WS stays open
    expect((wsInstances[0] as unknown as { close: ReturnType<typeof vi.fn> }).close).not.toHaveBeenCalled();

    u2();
    // All gone — WS closed
    expect((wsInstances[0] as unknown as { close: ReturnType<typeof vi.fn> }).close).toHaveBeenCalled();
  });

  it("does nothing when groupId is undefined", () => {
    const cb = vi.fn();
    renderHook(() => useGroupLive(undefined, cb));

    expect(wsInstances.length).toBe(0);
  });

  it("ignores non-changed messages", () => {
    const cb = vi.fn();
    renderHook(() => useGroupLive("group-1", cb));

    const ws = wsInstances[0];
    if (ws?.onmessage) {
      ws.onmessage(new MessageEvent("message", { data: "ping" }));
    }
    act(() => vi.advanceTimersByTime(2_000));

    expect(cb).not.toHaveBeenCalled();
  });
});
