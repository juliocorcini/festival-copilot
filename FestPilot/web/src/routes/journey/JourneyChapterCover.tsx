/**
 * Journey chapter cover — editorial layout per Julio's visual direction.
 *
 * Layout: vivid image FULL BLEED on top → text in cream body BELOW.
 * NOT: darkened image with text overlay. The image breathes.
 *
 * The gradient is a subtle paper-edge junction where the image meets the
 * body, creating an editorial magazine feel. Text sits on a warm cream
 * background below the image, not on top of it.
 *
 * Assets are 1280×853 WebP, lazy-loaded with descriptive alt text.
 */

import { useState } from "react";
import type { JourneyChapter } from "../../domain/journeyChapters";
import type { TranslateFn } from "../../i18n";

interface Props {
  chapter: JourneyChapter;
  t: TranslateFn;
}

export function JourneyChapterCover({ chapter, t }: Props): JSX.Element {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const title = t(chapter.titleKey as Parameters<typeof t>[0]);
  const subtitle = t(chapter.subtitleKey as Parameters<typeof t>[0]);
  const assetPath = `/assets/journey/${chapter.illustrationSlot}.webp`;

  return (
    <div className="journey-cover-v2">
      {/* Full-bleed image area */}
      <div
        className="journey-cover-v2-img-wrap"
        style={{
          background: `linear-gradient(160deg, ${chapter.color} 0%, ${chapter.colorEnd} 100%)`,
        }}
      >
        {!imgError && (
          <img
            src={assetPath}
            alt={`${title} — ${subtitle}`}
            className={`journey-cover-v2-img ${imgLoaded ? "loaded" : ""}`}
            loading="lazy"
            width={1280}
            height={853}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgError(true)}
          />
        )}
        {/* Chapter number badge */}
        <div className="journey-cover-v2-badge" style={{ background: chapter.color }}>
          <span className="ms" style={{ fontSize: 16 }}>{chapter.icon}</span>
          {chapter.order}
        </div>
      </div>

      {/* Paper-edge junction — warm gradient from image to body */}
      <div className="journey-cover-v2-edge" style={{
        background: `linear-gradient(to bottom, ${chapter.color}30, transparent)`,
      }} />

      {/* Text area — cream editorial body, text NOT on the image */}
      <div className="journey-cover-v2-text">
        <h2 className="journey-cover-v2-title poster">{title}</h2>
        <p className="journey-cover-v2-subtitle">{subtitle}</p>
      </div>
    </div>
  );
}
