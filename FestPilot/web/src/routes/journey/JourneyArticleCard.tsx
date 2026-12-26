/**
 * Journey article card — 3 visual tiers for varied rhythm.
 *
 * - hero:  Large card with accent border, prominent title + summary
 * - mid:   Medium card with icon, title, and one-line summary
 * - mini:  Compact row — icon + title only
 *
 * All tiers link to the same article detail route (GuideArticleView).
 * The tier is assigned by position within the chapter (first = hero,
 * next 2 = mid, rest = mini).
 */

import { Link } from "react-router-dom";
import { ACTION_REGISTRY, type GuideActionId, type GuideArticle } from "../../domain/guide";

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

  if (tier === "hero") {
    return (
      <Link
        to={`/f/${slug}/guide/${article.slug}`}
        className="journey-card journey-card-hero"
        data-testid={`journey-article-${article.slug}`}
      >
        <div className="journey-card-hero-icon">
          <span className="ms" aria-hidden="true">{icon}</span>
        </div>
        <h3 className="journey-card-hero-title poster">{title}</h3>
        <p className="journey-card-hero-summary">{summary}</p>
        <span className="journey-card-arrow ms" aria-hidden="true">chevron_right</span>
      </Link>
    );
  }

  if (tier === "mid") {
    return (
      <Link
        to={`/f/${slug}/guide/${article.slug}`}
        className="journey-card journey-card-mid"
        data-testid={`journey-article-${article.slug}`}
      >
        <span className="ms journey-card-mid-icon" aria-hidden="true">{icon}</span>
        <div className="journey-card-mid-text">
          <span className="journey-card-mid-title">{title}</span>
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
      className="journey-card journey-card-mini"
      data-testid={`journey-article-${article.slug}`}
    >
      <span className="ms journey-card-mini-icon" aria-hidden="true">{icon}</span>
      <span className="journey-card-mini-title">{title}</span>
      <span className="journey-card-arrow ms" aria-hidden="true">chevron_right</span>
    </Link>
  );
}
