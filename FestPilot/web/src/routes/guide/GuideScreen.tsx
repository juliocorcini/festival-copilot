/**
 * Guide module (Steps 03–05 — LEIA).
 *
 * Routes:
 *   /f/:slug/guide          → guide index (categories, search, featured)
 *   /f/:slug/guide/:article → single article detail
 *
 * Step 05 integrates the real catalog from the API. When the catalog is not
 * available (loading/error/empty), a graceful "coming soon" state is shown
 * with a setup banner. No onboarding required.
 *
 * Search runs locally in EN and PT (guideSearch.ts). The guide context is
 * separate from music: a `guide:slug` edition key tracks guide-only progress.
 */

import { useCallback, useMemo, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { StackHeader } from "../../app/StackHeader";
import { useT } from "../../i18n";
import { useLanguage } from "../../app/settings";
import { useGuide } from "../../data/useGuide";
import { useOnboarding } from "../../data/localStore";
import { ACTION_REGISTRY, type GuideActionId, type GuideArticle } from "../../domain/guide";
import { useEditionProgress } from "../../data/companionStore";

// ---------------------------------------------------------------------------
// Step 03 backward compat: test-only articles behind localStorage flag
// ---------------------------------------------------------------------------

function isGuideTestMode(): boolean {
  try {
    return localStorage.getItem("__fp_guide_test") === "1";
  } catch {
    return false;
  }
}

function getTestArticles(): Record<string, { title: Record<string, string>; body: Record<string, string> }> {
  if (!isGuideTestMode()) return {};
  return {
    "getting-started": {
      title: { en: "Getting started at the festival", pt: "Começando no festival" },
      body: {
        en: "Welcome to the festival guide! This is a test article for the minimal guide module. The full catalog with real content will be available soon.",
        pt: "Bem-vindo ao guia do festival! Este é um artigo de teste do módulo mínimo do guia. O catálogo completo com conteúdo real estará disponível em breve.",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function GuideScreen(): JSX.Element {
  const { slug, article } = useParams<{ slug: string; article?: string }>();
  if (article) {
    return <GuideArticleView slug={slug!} articleSlug={article} />;
  }
  return <GuideIndex slug={slug!} />;
}

// ---------------------------------------------------------------------------
// Guide Index
// ---------------------------------------------------------------------------

function GuideIndex({ slug }: { slug: string }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";
  const { catalog, loading, error, search, isPreview } = useGuide(slug);
  const { onboarding } = useOnboarding();
  const { progress } = useEditionProgress(`guide:${slug}`);
  const showSetupBanner = !onboarding?.completed;
  const [query, setQuery] = useState("");

  const testArticles = Object.entries(getTestArticles());

  const searchResults = useMemo(() => {
    if (!query.trim()) return null;
    return search(query);
  }, [query, search]);

  const articles = catalog?.articles ?? [];
  const categories = catalog?.categories ?? [];

  // Featured: first 4 articles (or saved articles if any)
  const savedSlugs = progress.savedArticleSlugs;
  const featured = useMemo(() => {
    if (savedSlugs.length > 0) {
      return articles.filter((a) => savedSlugs.includes(a.slug)).slice(0, 4);
    }
    return articles.slice(0, 4);
  }, [articles, savedSlugs]);

  // Group articles by category
  const byCategory = useMemo(() => {
    const map = new Map<string, GuideArticle[]>();
    for (const a of articles) {
      const list = map.get(a.categoryId) ?? [];
      list.push(a);
      map.set(a.categoryId, list);
    }
    return map;
  }, [articles]);

  // Search result articles
  const searchArticles = useMemo(() => {
    if (!searchResults) return null;
    return searchResults
      .map((r) => articles.find((a) => a.slug === r.slug))
      .filter(Boolean) as GuideArticle[];
  }, [searchResults, articles]);

  const hasContent = articles.length > 0 || testArticles.length > 0;

  return (
    <>
      <StackHeader title={t("guide.title")} backTo="/" />
      <div className="screen" style={{ padding: "0 16px 24px" }}>
        {/* Draft preview banner */}
        {isPreview && (
          <div
            style={{
              background: "var(--warn, #f59e0b)", color: "#000", padding: "8px 14px",
              borderRadius: 8, marginBottom: 12, fontSize: 13, fontWeight: 600, textAlign: "center",
            }}
            data-testid="guide-preview-banner"
          >
            ⚠️ {t("guide.previewBanner")}
          </div>
        )}

        {showSetupBanner && (
          <button
            className="glass info-note"
            style={{ marginBottom: 16, cursor: "pointer", width: "100%", textAlign: "left" }}
            onClick={() => navigate("/onboarding")}
            data-testid="guide-setup-banner"
          >
            <span className="ms" style={{ color: "var(--accent)", fontSize: 18 }}>festival</span>
            <div>{t("guide.publicBanner")}</div>
          </button>
        )}

        {/* Search */}
        {hasContent && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ position: "relative" }}>
              <span className="ms" style={{ position: "absolute", left: 12, top: 10, fontSize: 20, color: "var(--muted)" }}>search</span>
              <input
                type="search"
                data-testid="guide-search"
                placeholder={t("guide.searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{
                  width: "100%", padding: "10px 12px 10px 40px", borderRadius: 12,
                  border: "1px solid var(--border)", background: "var(--surface)",
                  fontSize: 15, color: "var(--ink)", outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>
          </div>
        )}

        {/* Search results */}
        {searchArticles !== null ? (
          searchArticles.length > 0 ? (
            <div data-testid="guide-search-results">
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
                {t("guide.searchResults")} ({searchArticles.length})
              </h2>
              <ArticleList articles={searchArticles} slug={slug} lang={lang} />
            </div>
          ) : (
            <div className="state" style={{ paddingTop: 32 }} data-testid="guide-no-results">
              <span className="ms" style={{ fontSize: 48 }}>search_off</span>
              <h2>{t("guide.noResults")}</h2>
              <p>{t("guide.noResultsHint")}</p>
            </div>
          )
        ) : (
          <>
            {/* Loading / Error */}
            {loading && (
              <div className="state" style={{ paddingTop: 32 }}>
                <span className="ms" style={{ fontSize: 48 }}>hourglass_empty</span>
                <p>{t("guide.loading")}</p>
              </div>
            )}

            {error && !loading && (
              <div className="state" style={{ paddingTop: 32 }}>
                <span className="ms" style={{ fontSize: 48 }}>cloud_off</span>
                <p>{error}</p>
              </div>
            )}

            {/* Featured */}
            {featured.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
                  {savedSlugs.length > 0 ? t("guide.saved") : t("guide.featured")}
                </h2>
                <ArticleList articles={featured} slug={slug} lang={lang} />
              </div>
            )}

            {/* Categories */}
            {categories.length > 0 && (
              <div data-testid="guide-categories">
                {categories.map((cat) => {
                  const catArticles = byCategory.get(cat.id) ?? [];
                  if (catArticles.length === 0) return null;
                  return (
                    <div key={cat.id} style={{ marginBottom: 20 }}>
                      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, color: "var(--accent)" }}>
                        {cat.name[lang] || cat.name.en}
                      </h2>
                      <ArticleList articles={catArticles} slug={slug} lang={lang} />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Step 03 test articles fallback */}
            {testArticles.length > 0 && articles.length === 0 && !loading && (
              <>
                <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 12 }}>{t("guide.explore")}</h2>
                <div className="ob-options">
                  {testArticles.map(([key, art]) => (
                    <Link
                      key={key}
                      to={`/f/${slug}/guide/${key}`}
                      className="opt"
                      style={{ textDecoration: "none" }}
                      data-testid={`guide-article-${key}`}
                    >
                      <span className="opt-ico"><span className="ms">article</span></span>
                      <span className="opt-main">
                        <span className="opt-title">{art.title[lang] ?? art.title.en}</span>
                      </span>
                      <span className="ms">chevron_right</span>
                    </Link>
                  ))}
                </div>
              </>
            )}

            {/* Empty state: no published content yet */}
            {!hasContent && !loading && !error && (
              <div className="state">
                <span className="ms" style={{ fontSize: 48 }}>auto_stories</span>
                <h2>{t("guide.title")}</h2>
                <p>{t("guide.comingSoon")}</p>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Article list component
// ---------------------------------------------------------------------------

function ArticleList({ articles, slug, lang }: { articles: GuideArticle[]; slug: string; lang: "en" | "pt" }): JSX.Element {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {articles.map((a) => {
        const action = ACTION_REGISTRY[a.actionId as GuideActionId];
        return (
          <Link
            key={a.slug}
            to={`/f/${slug}/guide/${a.slug}`}
            style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 10, padding: "10px 4px", borderBottom: "1px solid var(--border)" }}
            data-testid={`guide-article-${a.slug}`}
          >
            <span className="ms" style={{ fontSize: 20, color: "var(--accent)", flexShrink: 0 }}>
              {action?.icon ?? "article"}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600, fontSize: 14, color: "var(--ink)", lineHeight: 1.3 }}>
                {a.title[lang] || a.title.en}
              </span>
              <span style={{ display: "block", fontSize: 12, color: "var(--muted)", lineHeight: 1.3, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {a.summary[lang] || a.summary.en}
              </span>
            </span>
            <span className="ms" style={{ color: "var(--muted)", fontSize: 18 }}>chevron_right</span>
          </Link>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Article detail view
// ---------------------------------------------------------------------------

function GuideArticleView({ slug, articleSlug }: { slug: string; articleSlug: string }): JSX.Element {
  const t = useT();
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";
  const { catalog, articleBySlug, loading, isPreview } = useGuide(slug);
  const { progress, saveArticle, removeArticle } = useEditionProgress(`guide:${slug}`);

  const article = articleBySlug(articleSlug);
  const isSaved = progress.savedArticleSlugs.includes(articleSlug);

  // Step 03 test article fallback
  const testArticles = getTestArticles();
  const testArticle = testArticles[articleSlug];

  const handleSave = useCallback(() => {
    if (isSaved) {
      removeArticle(articleSlug);
    } else {
      saveArticle(articleSlug);
    }
  }, [isSaved, articleSlug, saveArticle, removeArticle]);

  const handleShare = useCallback(async () => {
    const origin = window.location.origin;
    const url = `${origin}/f/${slug}/guide/${articleSlug}`;
    const title = article ? (article.title[lang] || article.title.en) : articleSlug;

    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // User cancelled — not an error.
      }
    } else if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Clipboard not available — silent fallback.
        fallbackCopy(url);
      }
    } else {
      fallbackCopy(url);
    }
  }, [slug, articleSlug, article, lang]);

  // Real article from catalog
  if (article) {
    const sources = catalog?.sources ?? {};
    const nextArticle = article.next ? articleBySlug(article.next) : undefined;
    const relatedArticle = article.related ? articleBySlug(article.related) : undefined;

    return (
      <>
        <StackHeader title={article.title[lang] || article.title.en} backTo={`/f/${slug}/guide`} />
        <div className="screen" style={{ padding: 16 }} data-testid="guide-article-detail">
          {/* Draft preview banner */}
          {isPreview && (
            <div
              style={{
                background: "var(--warn, #f59e0b)", color: "#000", padding: "8px 14px",
                borderRadius: 8, marginBottom: 12, fontSize: 13, fontWeight: 600, textAlign: "center",
              }}
              data-testid="guide-preview-banner"
            >
              ⚠️ {t("guide.previewBanner")}
            </div>
          )}
          {/* Question */}
          <h1 style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2, marginBottom: 8 }}>
            {article.title[lang] || article.title.en}
          </h1>

          {/* Summary (the answer) */}
          <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--ink)", marginBottom: 20, fontWeight: 500 }}>
            {article.summary[lang] || article.summary.en}
          </p>

          {/* Body blocks */}
          {article.blocks.map((block, i) => (
            <div key={i} style={{ marginBottom: 16 }}>
              {block.heading && (
                <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, color: "var(--accent)" }}>
                  {block.heading[lang] || block.heading.en}
                </h3>
              )}
              <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--ink)" }}>
                {block.text[lang] || block.text.en}
              </p>
            </div>
          ))}

          {/* Callout (Julio's tip) */}
          {article.callout && (
            <div
              className="glass"
              style={{ padding: 14, marginBottom: 16, borderLeft: "3px solid var(--accent)" }}
              data-testid="guide-callout"
            >
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4, color: "var(--accent)" }}>
                💡 {article.callout.title[lang] || article.callout.title.en}
              </div>
              <p style={{ fontSize: 13, lineHeight: 1.5, color: "var(--ink)", margin: 0 }}>
                {article.callout.text[lang] || article.callout.text.en}
              </p>
            </div>
          )}

          {/* Sources */}
          {article.sourceIds.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <h4 style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 6, textTransform: "uppercase" }}>
                {t("guide.sources")}
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {article.sourceIds.map((sid) => {
                  const src = sources[sid];
                  if (!src) return null;
                  return (
                    <a
                      key={sid}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: 12, color: "var(--accent)", wordBreak: "break-all" }}
                      data-testid={`guide-source-${sid}`}
                    >
                      {new URL(src.url).hostname.replace("www.", "")} ↗
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            <button className="btn btn-ghost" onClick={handleSave} data-testid="guide-save">
              <span className="ms">{isSaved ? "bookmark" : "bookmark_border"}</span>
              {isSaved ? t("guide.unsave") : t("guide.save")}
            </button>
            <button className="btn btn-ghost" onClick={handleShare} data-testid="guide-share">
              <span className="ms">share</span>
              {t("guide.share")}
            </button>
          </div>

          {/* Next / Related */}
          {(nextArticle || relatedArticle) && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
              {nextArticle && (
                <Link
                  to={`/f/${slug}/guide/${nextArticle.slug}`}
                  style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none", padding: "8px 0" }}
                  data-testid="guide-next"
                >
                  <span className="ms" style={{ color: "var(--accent)" }}>arrow_forward</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
                    {nextArticle.title[lang] || nextArticle.title.en}
                  </span>
                </Link>
              )}
              {relatedArticle && relatedArticle.slug !== nextArticle?.slug && (
                <Link
                  to={`/f/${slug}/guide/${relatedArticle.slug}`}
                  style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none", padding: "8px 0" }}
                  data-testid="guide-related"
                >
                  <span className="ms" style={{ color: "var(--muted)" }}>link</span>
                  <span style={{ fontSize: 14, color: "var(--muted)" }}>
                    {relatedArticle.title[lang] || relatedArticle.title.en}
                  </span>
                </Link>
              )}
            </div>
          )}
        </div>
      </>
    );
  }

  // Step 03 test article fallback
  if (testArticle) {
    return (
      <>
        <StackHeader title={testArticle.title[lang] ?? testArticle.title.en} backTo={`/f/${slug}/guide`} />
        <div className="screen" style={{ padding: 16 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, marginBottom: 16 }}>
            {testArticle.title[lang] ?? testArticle.title.en}
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--ink)" }}>
            {testArticle.body[lang] ?? testArticle.body.en}
          </p>
        </div>
      </>
    );
  }

  // Loading
  if (loading) {
    return (
      <>
        <StackHeader title={t("guide.title")} backTo={`/f/${slug}/guide`} />
        <div className="screen">
          <div className="state" style={{ paddingTop: 40 }}>
            <span className="ms" style={{ fontSize: 48 }}>hourglass_empty</span>
            <p>{t("guide.loading")}</p>
          </div>
        </div>
      </>
    );
  }

  // Not found
  return (
    <>
      <StackHeader title={t("guide.title")} backTo={`/f/${slug}/guide`} />
      <div className="screen">
        <div className="state">
          <span className="ms" style={{ fontSize: 48 }}>search_off</span>
          <h2>{t("guide.articleNotFound")}</h2>
          <Link to={`/f/${slug}/guide`} className="btn btn-ghost" style={{ marginTop: 16 }}>
            {t("guide.back")}
          </Link>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fallbackCopy(text: string): void {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}
