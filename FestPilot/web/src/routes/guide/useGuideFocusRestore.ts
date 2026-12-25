/**
 * A11Y-03: Restore focus to the last-visited article after back navigation.
 * WCAG SC 2.4.3 (Focus Order).
 *
 * When the user navigates Guide List → Article → Back, focus returns to the
 * article link they came from. Fallback chain: article link → h1 → #main.
 *
 * Uses module-level variable (not React state) to survive component
 * unmount/remount during SPA navigation. Not persisted to storage.
 */
import { useCallback, useEffect } from "react";

let lastClickedSlug: string | null = null;

/** Call when the user clicks/taps an article link. */
export function setLastGuideArticle(slug: string): void {
  lastClickedSlug = slug;
}

/**
 * Attempt to restore focus to the last-clicked article link.
 * Returns true if focus was restored, false otherwise.
 */
export function restoreGuideFocus(): boolean {
  if (!lastClickedSlug) return false;

  const slug = lastClickedSlug;
  lastClickedSlug = null; // consume — don't restore again on next mount

  // Try: exact article link
  const link = document.querySelector<HTMLElement>(`a[href*="/guide/${slug}"]`);
  if (link) {
    requestAnimationFrame(() => {
      link.focus({ preventScroll: false });
      link.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    return true;
  }

  // Fallback: page heading
  const heading = document.querySelector<HTMLElement>("h1");
  if (heading) {
    if (heading.tabIndex < 0) heading.tabIndex = -1;
    requestAnimationFrame(() => heading.focus({ preventScroll: true }));
    return true;
  }

  // Fallback: main (skip link target)
  const main = document.querySelector<HTMLElement>("#main");
  if (main) {
    requestAnimationFrame(() => main.focus({ preventScroll: true }));
    return true;
  }

  return false;
}

/** React hook: tracks last-clicked slug + auto-restores on mount. */
export function useGuideFocusRestore(): {
  onArticleClick: (slug: string) => void;
} {
  const onArticleClick = useCallback((slug: string) => {
    setLastGuideArticle(slug);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      restoreGuideFocus();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  return { onArticleClick };
}
