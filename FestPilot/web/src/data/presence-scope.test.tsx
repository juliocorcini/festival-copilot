import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useGroupPresence } from "./presence";
import { api } from "./api";
import type { GroupPresenceDto } from "./types";
vi.mock("./api", () => ({ api: { getGroupPresence: vi.fn() } }));
vi.mock("./groups", () => ({ useGroupLive: vi.fn() }));
vi.mock("./useFocusRefetch", () => ({ useFocusRefetch: () => ({ markFetched: vi.fn() }) }));
vi.mock("./useVisibilityInterval", () => ({ useVisibilityInterval: vi.fn() }));
vi.mock("./useTabLeader", () => ({ useTabLeader: () => false }));
const roster = (groupId: string): GroupPresenceDto => ({
  groupId, memberCount: 1, liveCount: 1, members: [], inbox: [],
  me: { shareMode: "stage", live: false, liveSecondsLeft: null },
  precise: [{ userId: "dummy", lat: 1, lng: 1, accuracyMeters: 1, ageSeconds: 0, updatedAtUtc: new Date().toISOString(), expiresAtUtc: new Date(Date.now()+120000).toISOString() }],
});
beforeEach(() => vi.resetAllMocks());
describe("presence scope and fail-closed behavior", () => {
  it("does not show old roster after changing group or leaving", async () => {
    vi.mocked(api.getGroupPresence).mockResolvedValueOnce(roster("a")).mockImplementationOnce(() => new Promise(() => {}));
    const { result, rerender } = renderHook(({ id }: { id: string | undefined }) => useGroupPresence(id), { initialProps: { id: "a" as string | undefined } });
    await waitFor(() => expect(result.current.presence?.groupId).toBe("a"));
    rerender({id:"b"});
    expect(result.current.presence).toBeNull();
    rerender({id:undefined});
    expect(result.current.presence).toBeNull();
  });
  it("clears previously authorized precise data if refresh fails", async () => {
    vi.mocked(api.getGroupPresence).mockResolvedValueOnce(roster("a")).mockRejectedValueOnce(new Error("not a member"));
    const { result } = renderHook(() => useGroupPresence("a"));
    await waitFor(() => expect(result.current.presence?.precise).toHaveLength(1));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.presence).toBeNull();
  });
  it("rejects mismatched group and expired precise window in response", async () => {
    const old = roster("a"); old.precise[0]!.expiresAtUtc = new Date(Date.now()-1000).toISOString();
    vi.mocked(api.getGroupPresence).mockResolvedValueOnce(old).mockResolvedValueOnce(roster("wrong"));
    const { result } = renderHook(() => useGroupPresence("a"));
    await waitFor(() => expect(result.current.presence?.precise).toHaveLength(0));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.presence).toBeNull();
  });
  it("expires exact coordinates when the fix becomes stale before the sharing window", async () => {
    vi.useFakeTimers();
    try {
      const soon = roster("a");
      soon.precise[0]!.fixExpiresAtUtc = new Date(Date.now() + 100).toISOString();
      vi.mocked(api.getGroupPresence).mockResolvedValue(soon);
      const { result, unmount } = renderHook(() => useGroupPresence("a"));
      await act(async () => { await Promise.resolve(); });
      expect(result.current.presence?.precise).toHaveLength(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(99); });
      expect(result.current.presence?.precise).toHaveLength(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(result.current.presence?.precise).toHaveLength(0);
      expect(api.getGroupPresence).toHaveBeenCalledTimes(1);
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });
  it("expires exact coordinates without a further fetch", async () => {
    vi.useFakeTimers();
    try {
      const soon = roster("a");
      soon.precise[0]!.expiresAtUtc = new Date(Date.now() + 100).toISOString();
      vi.mocked(api.getGroupPresence).mockResolvedValue(soon);
      const { result, unmount } = renderHook(() => useGroupPresence("a"));
      await act(async () => { await Promise.resolve(); });
      expect(result.current.presence?.precise).toHaveLength(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(99); });
      expect(result.current.presence?.precise).toHaveLength(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(result.current.presence?.precise).toHaveLength(0);
      expect(api.getGroupPresence).toHaveBeenCalledTimes(1);
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
