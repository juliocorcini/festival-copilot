/**
 * Journey chapter bar — sticky horizontal pill navigation below the header.
 *
 * Uses IntersectionObserver in the parent to track the active chapter;
 * this component just renders pills and an index button.
 */

import { useEffect, useRef } from "react";
import type { JourneyChapter } from "../../domain/journeyChapters";
import type { GuideArticle } from "../../domain/guide";
import type { TranslateFn } from "../../i18n";

interface Props {
  chapters: JourneyChapter[];
  activeChapter: string;
  articlesByChapter: Map<string, GuideArticle[]>;
  onChapterClick: (id: string) => void;
  onIndexClick: () => void;
  t: TranslateFn;
}

export function JourneyChapterBar({
  chapters, activeChapter, articlesByChapter, onChapterClick, onIndexClick, t,
}: Props): JSX.Element {
  const activeRef = useRef<HTMLButtonElement>(null);

  // Auto-scroll active pill into view
  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [activeChapter]);

  return (
    <nav className="journey-chapter-bar" aria-label="Chapters">
      <div className="journey-chapter-pills">
        {chapters.map((ch) => {
          const count = articlesByChapter.get(ch.id)?.length ?? 0;
          const isActive = ch.id === activeChapter;
          return (
            <button
              key={ch.id}
              ref={isActive ? activeRef : undefined}
              className={`journey-pill ${isActive ? "active" : ""}`}
              onClick={() => onChapterClick(ch.id)}
              aria-current={isActive ? "true" : undefined}
              style={isActive ? { borderColor: ch.color, background: `${ch.color}20` } : undefined}
            >
              <span
                className="journey-pill-dot"
                style={{ background: ch.color }}
              />
              <span className="journey-pill-label">{ch.order}</span>
              {count > 0 && (
                <span className="journey-pill-count">{count}</span>
              )}
            </button>
          );
        })}
      </div>
      <button
        className="journey-index-btn"
        onClick={onIndexClick}
        aria-label={t("journey.index")}
      >
        <span className="ms">menu_book</span>
      </button>
    </nav>
  );
}
