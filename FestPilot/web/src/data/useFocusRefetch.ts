/**
 * Focus/visibility refetch with stale guard (D1 mitigation).
 *
 * Fires `callback` when the tab regains focus or becomes visible,
 * UNLESS a fetch completed within `staleMs`. Prevents the burst of
 * N simultaneous API calls that occurs when multiple hooks all
 * register independent focus listeners.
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

  const markFetched = useCallback(() => {
    lastFetchRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const onFocus = (): void => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFetchRef.current < staleMs) return;
      callbackRef.current();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [enabled, staleMs]);

  return { markFetched };
}
