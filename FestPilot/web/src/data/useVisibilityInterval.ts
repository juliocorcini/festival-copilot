/**
 * Visibility-aware setInterval — only ticks when the tab is visible.
 *
 * When the tab goes hidden, the interval is cleared (saves D1 reads).
 * When the tab becomes visible again, the callback fires immediately
 * (catch-up) and the interval restarts.
 *
 * Drop-in replacement for the pattern:
 *   useEffect(() => { const id = setInterval(fn, ms); return () => clearInterval(id); }, [deps])
 */
import { useEffect, useRef } from "react";

export function useVisibilityInterval(
  callback: () => void,
  intervalMs: number,
  enabled: boolean,
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!enabled) return;

    let timerId: ReturnType<typeof setInterval> | null = null;

    const start = (): void => {
      if (timerId !== null) return;
      timerId = setInterval(() => callbackRef.current(), intervalMs);
    };

    const stop = (): void => {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    const onVisibility = (): void => {
      if (document.visibilityState === "visible") {
        callbackRef.current();
        start();
      } else {
        stop();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);

    if (document.visibilityState === "visible") {
      start();
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [intervalMs, enabled]);
}
