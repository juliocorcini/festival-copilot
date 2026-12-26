/**
 * Scoped, visibility-aware tab leader election via BroadcastChannel.
 *
 * Purpose: When multiple tabs poll the same resource (groupId + hook),
 * only the leader tab actually fires setInterval. This reduces D1 reads
 * when users have multiple tabs of the same group open.
 *
 * Security constraints:
 * - Channel is scoped by `scopeKey` (groupId + hook name) — tabs polling
 *   different groups or different resources never interfere.
 * - ONLY visible tabs can be leaders. A hidden tab immediately yields.
 * - NO DATA is shared over the channel — only "I'm alive" heartbeats.
 *   Each tab fetches its own data when it becomes leader.
 * - GPS coordinates, tokens, and user data never cross the channel.
 *
 * Fallback: if BroadcastChannel is unavailable, every visible tab polls
 * (safe — just no dedup).
 */
import { useEffect, useRef, useState } from "react";

const HEARTBEAT_MS = 5_000;
const TIMEOUT_MS = HEARTBEAT_MS * 2.5;

let tabId: string | null = null;
function getTabId(): string {
  if (!tabId) tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return tabId;
}

/**
 * @param scopeKey Unique key scoping the leader election.
 *   Convention: `fp-leader-{hookName}-{groupId}`.
 *   Pass empty string or undefined to disable (returns true = always poll).
 */
export function useTabLeader(scopeKey?: string): boolean {
  const [isLeader, setIsLeader] = useState(true);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastLeaderTs = useRef(0);
  const currentLeader = useRef<string>(getTabId());

  useEffect(() => {
    if (!scopeKey) {
      setIsLeader(true);
      return;
    }

    if (typeof BroadcastChannel === "undefined") {
      setIsLeader(true);
      return;
    }

    const myId = getTabId();
    let channel: BroadcastChannel;
    try {
      channel = new BroadcastChannel(scopeKey);
    } catch {
      setIsLeader(true);
      return;
    }
    channelRef.current = channel;

    const isVisible = (): boolean => document.visibilityState === "visible";

    const claim = (): void => {
      if (!isVisible()) return;
      currentLeader.current = myId;
      lastLeaderTs.current = Date.now();
      setIsLeader(true);
      try { channel.postMessage({ type: "hb", id: myId, ts: Date.now() }); } catch {}
    };

    const yield_ = (): void => {
      if (currentLeader.current === myId) {
        currentLeader.current = "";
        setIsLeader(false);
        try { channel.postMessage({ type: "yield", id: myId }); } catch {}
      }
    };

    channel.onmessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; id?: string; ts?: number } | undefined;
      if (!data) return;

      if (data.type === "yield" && data.id === currentLeader.current) {
        lastLeaderTs.current = 0;
        if (isVisible()) claim();
        return;
      }

      if (data.type === "hb" && data.id !== myId) {
        const theirTs = data.ts ?? 0;
        if (theirTs >= lastLeaderTs.current) {
          currentLeader.current = data.id!;
          lastLeaderTs.current = theirTs;
          setIsLeader(false);
        }
      }
    };

    const onVisibility = (): void => {
      if (isVisible()) {
        if (!currentLeader.current || Date.now() - lastLeaderTs.current > TIMEOUT_MS) {
          claim();
        }
      } else {
        yield_();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);

    if (isVisible()) {
      claim();
    } else {
      setIsLeader(false);
    }

    const heartbeatId = setInterval(() => {
      if (!isVisible()) {
        yield_();
        return;
      }
      if (currentLeader.current === myId) {
        try { channel.postMessage({ type: "hb", id: myId, ts: Date.now() }); } catch {}
        lastLeaderTs.current = Date.now();
      } else if (Date.now() - lastLeaderTs.current > TIMEOUT_MS) {
        claim();
      }
    }, HEARTBEAT_MS);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(heartbeatId);
      try { channel.postMessage({ type: "yield", id: myId }); } catch {}
      try { channel.close(); } catch {}
      channelRef.current = null;
    };
  }, [scopeKey]);

  return isLeader;
}
