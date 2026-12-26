/**
 * Focus/visibility/reconnect refetch with stale guard (D1 mitigation).
 *
 * Fires `callback` when:
 *   - Tab regains focus or becomes visible
 *   - Browser reconnects (online event) — immediate, no stale guard
 *   - Hook transitions from disabled → enabled — resets stale guard so first
 *     focus/reconnect is never suppressed
 *
 * UNLESS a fetch completed within `staleMs` (focus/visibility only —
 * reconnect always fires because network data may have changed).
 *
 * Usage:
 *   const { markFetched } = useFocusRefetch(reload, !!groupId);
 *   // After each successful API fetch:
 *   markFetched();
 */
import { useCallback, useEffect, useRef } from "react";

const DEFAULT_STALE_MS = 10_000;

export function useFocusRefetch(
  callback: () => void,
  enabled: boolean,
  staleMs: number = DEFAULT_STALE_MS,
): { markFetched: () => void } {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;
  const lastFetchRef = useRef(0);
  const prevEnabled = useRef(enabled);

  const markFetched = useCallback(() => {
    lastFetchRef.current = Date.now();
  }, []);

  // Reset stale guard on enable transition (disabled → enabled) so the
  // very first focus/reconnect after enable is never suppressed.
  useEffect(() => {
    if (enabled && !prevEnabled.current) {
      lastFetchRef.current = 0;
    }
    prevEnabled.current = enabled;
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    const onFocus = (): void => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFetchRef.current < staleMs) return;
      callbackRef.current();
    };

    // Reconnect always fires immediately — network data may have changed
    // while offline, stale guard does not apply.
    const onReconnect = (): void => {
      lastFetchRef.current = 0;
      callbackRef.current();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("online", onReconnect);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("online", onReconnect);
    };
  }, [enabled, staleMs]);

  return { markFetched };
}
