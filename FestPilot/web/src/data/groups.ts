/**
 * Group data hooks (Pillar 3a — UC-16/17).
 *
 * The server is the source of truth. `useGroup` keeps the member list fresh two ways:
 *   1. a best-effort WebSocket to the group's GroupRoom Durable Object (instant fan-out), and
 *   2. a refetch when the tab regains focus (the reliable fallback if the socket is down).
 * The socket is purely an enhancement — the UI is fully correct on the HTTP path alone.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, groupSocketUrl } from "./api";
import type { GroupDto, GroupMemberDto } from "./types";
import { useFocusRefetch } from "./useFocusRefetch";

export type LoadStatus = "loading" | "ready" | "error";

export interface MyGroupsState {
  groups: GroupDto[];
  status: LoadStatus;
  reload: () => void;
}

export function useMyGroups(): MyGroupsState {
  const [groups, setGroups] = useState<GroupDto[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setStatus("loading");
    api
      .listMyGroups(controller.signal)
      .then((list) => {
        if (!alive) return;
        setGroups(list);
        setStatus("ready");
      })
      .catch(() => {
        if (!alive || controller.signal.aborted) return;
        setStatus("error");
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { groups, status, reload };
}

export interface GroupState {
  group: GroupDto | null;
  members: GroupMemberDto[];
  status: LoadStatus;
  reload: () => void;
}

export function useGroup(groupId: string | undefined): GroupState {
  const [group, setGroup] = useState<GroupDto | null>(null);
  const [members, setMembers] = useState<GroupMemberDto[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const { markFetched } = useFocusRefetch(reload, !!groupId);

  useEffect(() => {
    if (!groupId) return;
    const controller = new AbortController();
    let alive = true;
    setStatus("loading");
    api
      .getGroup(groupId, controller.signal)
      .then((data) => {
        if (!alive) return;
        setGroup(data.group);
        setMembers(data.members);
        setStatus("ready");
        markFetched();
      })
      .catch(() => {
        if (!alive || controller.signal.aborted) return;
        setStatus("error");
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [groupId, nonce]);

  useGroupLive(groupId, reload);

  return { group, members, status, reload };
}

// ── Shared WebSocket pool (D1 mitigation: one WS per group per tab) ───────────
//
// Before this refactor, every hook that called useGroupLive created its OWN
// WebSocket to the same GroupRoom DO. With 5 hooks per group screen, that was
// 5 connections × 1 "changed" message = 5 simultaneous API refetches. The pool
// keeps ONE connection per group and debounces the fan-out by 1s so all hooks
// batch into a single React re-render.

interface WsPoolEntry {
  ws: WebSocket | null;
  listeners: Set<() => void>;
  retryTimer: ReturnType<typeof setTimeout> | null;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  closedByUs: boolean;
}

const wsPool = new Map<string, WsPoolEntry>();
const WS_CHANGED_DEBOUNCE_MS = 1_000;

function subscribeGroupChanged(groupId: string, onChange: () => void): () => void {
  let entry = wsPool.get(groupId);

  if (!entry) {
    const e: WsPoolEntry = {
      ws: null,
      listeners: new Set(),
      retryTimer: null,
      debounceTimer: null,
      closedByUs: false,
    };

    const notify = (): void => {
      if (e.debounceTimer) clearTimeout(e.debounceTimer);
      e.debounceTimer = setTimeout(() => {
        e.debounceTimer = null;
        for (const fn of e.listeners) fn();
      }, WS_CHANGED_DEBOUNCE_MS);
    };

    const connect = (): void => {
      if (typeof WebSocket === "undefined") return;
      try {
        e.ws = new WebSocket(groupSocketUrl(groupId));
      } catch { return; }
      e.ws.onmessage = (ev) => {
        if (typeof ev.data === "string" && ev.data.includes("changed")) notify();
      };
      e.ws.onclose = () => {
        if (e.closedByUs) return;
        e.retryTimer = setTimeout(connect, 4000);
      };
    };

    connect();
    wsPool.set(groupId, e);
    entry = e;
  }

  entry.listeners.add(onChange);

  return () => {
    if (!entry) return;
    entry.listeners.delete(onChange);
    if (entry.listeners.size === 0) {
      entry.closedByUs = true;
      if (entry.retryTimer) clearTimeout(entry.retryTimer);
      if (entry.debounceTimer) clearTimeout(entry.debounceTimer);
      try { entry.ws?.close(); } catch { /* already closed */ }
      wsPool.delete(groupId);
    }
  };
}

/** Best-effort realtime: shared WS per group, 1s debounce on "changed" fan-out. */
export function useGroupLive(groupId: string | undefined, onChange: () => void): void {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!groupId) return;
    return subscribeGroupChanged(groupId, () => onChangeRef.current());
  }, [groupId]);
}
