/**
 * Journey chapter cover — the visual header for each chapter.
 *
 * Renders a gradient cover with an illustration slot. When Dave delivers
 * the actual illustration assets, they load via <img> with lazy loading
 * and descriptive alt text. Until then, the gradient-only cover is shown.
 *
 * The gradient uses the chapter's color tokens for visual differentiation.
 */

import { useState } from "react";
import type { JourneyChapter } from "../../domain/journeyChapters";
import type { TranslateFn } from "../../i18n";

interface Props {
  chapter: JourneyChapter;
  t: TranslateFn;
}

export function JourneyChapterCover({ chapter, t }: Props): JSX.Element {
  const [imgError, setImgError] = useState(false);
  const title = t(chapter.titleKey as Parameters<typeof t>[0]);
  const subtitle = t(chapter.subtitleKey as Parameters<typeof t>[0]);
  const assetPath = `/assets/journey/${chapter.illustrationSlot}.webp`;

  return (
    <div
      className="journey-cover"
      style={{
        background: `linear-gradient(160deg, ${chapter.color} 0%, ${chapter.colorEnd} 60%, var(--bg) 100%)`,
      }}
    >
      {/* Illustration slot — lazy loaded, graceful fallback */}
      {!imgError && (
        <img
          src={assetPath}
          alt={`${title} — ${subtitle}`}
          className="journey-cover-img"
          loading="lazy"
          onError={() => setImgError(true)}
        />
      )}

      {/* Gradient overlay for text legibility */}
      <div className="journey-cover-overlay" />

      {/* Text content */}
      <div className="journey-cover-text">
        <div className="journey-cover-chapter-num">
          <span className="ms" style={{ fontSize: 20 }}>{chapter.icon}</span>
          {chapter.order}
        </div>
        <h2 className="journey-cover-title poster">{title}</h2>
        <p className="journey-cover-subtitle">{subtitle}</p>
      </div>
    </div>
  );
}
