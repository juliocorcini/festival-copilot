/**
 * Tab leader election via BroadcastChannel — only the leader tab polls the server.
 *
 * Protocol:
 * 1. Each tab claims leadership by broadcasting a heartbeat.
 * 2. If a newer heartbeat arrives, the tab yields leadership.
 * 3. If the leader tab closes (no heartbeat within 2× interval), another tab claims.
 *
 * Fallback: if BroadcastChannel is unavailable (Safari <15.4, Workers),
 * every tab acts as leader (safe — just no dedup).
 */
import { useEffect, useRef, useState } from "react";

const CHANNEL_NAME = "fp-tab-leader";
const HEARTBEAT_MS = 5_000;
const TIMEOUT_MS = HEARTBEAT_MS * 2.5;

let tabId: string | null = null;
function getTabId(): string {
  if (!tabId) tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return tabId;
}

export function useTabLeader(): boolean {
  const [isLeader, setIsLeader] = useState(true);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastLeaderHeartbeat = useRef(0);
  const currentLeader = useRef<string>(getTabId());

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      setIsLeader(true);
      return;
    }

    const myId = getTabId();
    let channel: BroadcastChannel;
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      setIsLeader(true);
      return;
    }
    channelRef.current = channel;

    const claim = (): void => {
      currentLeader.current = myId;
      lastLeaderHeartbeat.current = Date.now();
      setIsLeader(true);
      try { channel.postMessage({ type: "heartbeat", tabId: myId, ts: Date.now() }); } catch {}
    };

    channel.onmessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; tabId?: string; ts?: number } | undefined;
      if (!data || data.type !== "heartbeat") return;
      if (data.tabId === myId) return;

      const theirTs = data.ts ?? 0;
      if (data.tabId && theirTs >= lastLeaderHeartbeat.current) {
        currentLeader.current = data.tabId;
        lastLeaderHeartbeat.current = theirTs;
        setIsLeader(false);
      }
    };

    claim();

    const heartbeatId = setInterval(() => {
      if (currentLeader.current === myId) {
        try { channel.postMessage({ type: "heartbeat", tabId: myId, ts: Date.now() }); } catch {}
        lastLeaderHeartbeat.current = Date.now();
      } else {
        if (Date.now() - lastLeaderHeartbeat.current > TIMEOUT_MS) {
          claim();
        }
      }
    }, HEARTBEAT_MS);

    return () => {
      clearInterval(heartbeatId);
      try { channel.close(); } catch {}
      channelRef.current = null;
    };
  }, []);

  return isLeader;
}
