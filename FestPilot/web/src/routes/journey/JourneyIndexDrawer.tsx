/**
 * Journey index drawer — bottom sheet with all 8 chapters.
 *
 * Shows chapter title, tip count, color dot, and progress.
 * Tapping a chapter scrolls to it and closes the drawer.
 */

import { useCallback, useEffect, useRef } from "react";
import type { JourneyChapter } from "../../domain/journeyChapters";
import type { GuideArticle } from "../../domain/guide";
import type { TranslateFn } from "../../i18n";

interface Props {
  chapters: JourneyChapter[];
  articlesByChapter: Map<string, GuideArticle[]>;
  activeChapter: string;
  onChapterClick: (id: string) => void;
  onClose: () => void;
  t: TranslateFn;
}

export function JourneyIndexDrawer({
  chapters, articlesByChapter, activeChapter, onChapterClick, onClose, t,
}: Props): JSX.Element {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Focus trap + escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.focus({ preventScroll: true });
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleBackdropClick = useCallback((e: React.MouseEvent) => {
    if (e.target === backdropRef.current) onClose();
  }, [onClose]);

  return (
    <div
      ref={backdropRef}
      className="journey-drawer-backdrop"
      onClick={handleBackdropClick}
      aria-modal="true"
      role="dialog"
      aria-label={t("journey.index")}
    >
      <div ref={panelRef} className="journey-drawer" tabIndex={-1}>
        <div className="journey-drawer-header">
          <h2 className="journey-drawer-title">
            <span className="ms" style={{ fontSize: 20, color: "var(--accent)" }}>menu_book</span>
            {t("journey.index")}
          </h2>
          <button className="journey-drawer-close" onClick={onClose} aria-label="Close">
            <span className="ms">close</span>
          </button>
        </div>

        <div className="journey-drawer-list">
          {chapters.map((ch) => {
            const count = articlesByChapter.get(ch.id)?.length ?? 0;
            const isActive = ch.id === activeChapter;
            const title = t(ch.titleKey as Parameters<typeof t>[0]);

            return (
              <button
                key={ch.id}
                className={`journey-drawer-item ${isActive ? "active" : ""}`}
                onClick={() => onChapterClick(ch.id)}
              >
                <span className="journey-drawer-dot" style={{ background: ch.color }} />
                <span className="journey-drawer-num">{ch.order}</span>
                <span className="journey-drawer-label">
                  <span className="journey-drawer-ch-title">{title}</span>
                  <span className="journey-drawer-ch-count">
                    {t("journey.tipCount", { count })}
                  </span>
                </span>
                <span className="ms journey-drawer-arrow" aria-hidden="true">chevron_right</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
