/**
 * Journey article card — 3 visual tiers for varied rhythm.
 *
 * - hero:  Large card with contextual image (if available), title + summary
 * - mid:   Medium card with icon, title, and one-line summary
 * - mini:  Compact row — icon + title only
 *
 * All tiers link to the same article detail route (GuideArticleView).
 * Contextual images are loaded from journeyAssets.ts mapping.
 */

import { useState } from "react";
import { Link } from "react-router-dom";
import { ACTION_REGISTRY, type GuideActionId, type GuideArticle } from "../../domain/guide";
import { contextualAssetForSlug, JOURNEY_ASSET_BASE, BRAZIL_GUIDE_EDITION } from "../../domain/journeyAssets";
import { SAFETY_SLUGS } from "../../domain/journeyChapters";
import { BrazilSchematicMap } from "./BrazilSchematicMap";

type CardTier = "hero" | "mid" | "mini";

interface Props {
  article: GuideArticle;
  slug: string;
  lang: "en" | "pt";
  tier: CardTier;
}

export function JourneyArticleCard({ article, slug, lang, tier }: Props): JSX.Element {
  const title = article.title[lang] || article.title.en;
  const summary = article.summary[lang] || article.summary.en;
  const action = ACTION_REGISTRY[article.actionId as GuideActionId];
  const icon = action?.icon ?? "article";
  const isSafety = SAFETY_SLUGS.has(article.slug);
  const asset = contextualAssetForSlug(article.slug, slug);

  if (tier === "hero") {
    const showMap = article.slug === "location" && slug === BRAZIL_GUIDE_EDITION;
    return (
      <div className="journey-hero-block" data-testid={`journey-article-${article.slug}`}>
        <Link
          to={`/f/${slug}/guide/${article.slug}`}
          state={{ fromJourney: true }}
          className="journey-card journey-card-hero"
        >
          {/* Contextual image for hero cards */}
          {asset && <HeroImage asset={asset} lang={lang} />}

          <div className="journey-card-hero-content">
            <div className="journey-card-hero-top">
              <div className="journey-card-hero-icon">
                <span className="ms" aria-hidden="true">{icon}</span>
              </div>
              {isSafety && (
                <span className="journey-safety-badge">
                  <span className="ms" style={{ fontSize: 14 }}>emergency</span>
                </span>
              )}
            </div>
            <h3 className="journey-card-hero-title poster">{title}</h3>
            <p className="journey-card-hero-summary">{summary}</p>
          </div>
          <span className="journey-card-arrow ms" aria-hidden="true">chevron_right</span>
        </Link>

        {/* Inline schematic map for the location article */}
        {showMap && <BrazilSchematicMap lang={lang} />}
      </div>
    );
  }

  if (tier === "mid") {
    return (
      <Link
        to={`/f/${slug}/guide/${article.slug}`}
          state={{ fromJourney: true }}
        className="journey-card journey-card-mid"
        data-testid={`journey-article-${article.slug}`}
      >
        <span className="ms journey-card-mid-icon" aria-hidden="true">{icon}</span>
        <div className="journey-card-mid-text">
          <span className="journey-card-mid-title">
            {isSafety && <span className="ms" style={{ fontSize: 14, color: "var(--danger-ink)", marginRight: 4 }}>emergency</span>}
            {title}
          </span>
          <span className="journey-card-mid-summary">{summary}</span>
        </div>
        <span className="journey-card-arrow ms" aria-hidden="true">chevron_right</span>
      </Link>
    );
  }

  // mini tier
  return (
    <Link
      to={`/f/${slug}/guide/${article.slug}`}
          state={{ fromJourney: true }}
      className="journey-card journey-card-mini"
      data-testid={`journey-article-${article.slug}`}
    >
      <span className="ms journey-card-mini-icon" aria-hidden="true">{icon}</span>
      <span className="journey-card-mini-title">{title}</span>
      <span className="journey-card-arrow ms" aria-hidden="true">chevron_right</span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Hero image sub-component
// ---------------------------------------------------------------------------

function HeroImage({ asset, lang }: {
  asset: NonNullable<ReturnType<typeof contextualAssetForSlug>>;
  lang: "en" | "pt";
}): JSX.Element {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const alt = asset.informative ? (lang === "pt" ? asset.altPt : asset.altEn) : "";

  if (error) return <></>;

  return (
    <div className="journey-card-hero-img-wrap">
      <img
        src={`${JOURNEY_ASSET_BASE}/${asset.file}`}
        alt={alt}
        className={`journey-card-hero-img ${loaded ? "loaded" : ""}`}
        loading="lazy"
        width={640}
        height={427}
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
      />
    </div>
  );
}
