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

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, useLocation, useNavigationType, Link } from "react-router-dom";
import { StackHeader } from "../../app/StackHeader";
import { useT, type TranslateFn } from "../../i18n";
import { useLanguage } from "../../app/settings";
import { useGuide } from "../../data/useGuide";
import { useOnboarding } from "../../data/localStore";
import { ACTION_REGISTRY, type GuideActionId, type GuideArticle } from "../../domain/guide";
import { relatedArticleLinks } from "../../domain/guideDiscovery";
import type { SearchResult } from "../../domain/guideSearch";
import { TemplateRenderer } from "./visuals/TemplateRenderer";
import { ReviewedFaqBlocks, reviewedFaqLayout } from "./visuals/ReviewedFaqBlocks";
import type { TemplateType } from "../../domain/guideTemplates";
import { useEditionProgress } from "../../data/companionStore";
import { useGuideFocusRestore } from "./useGuideFocusRestore";
import { GUIDE_PHASES, phaseForCategory } from "../../domain/guidePhases";
import { JOURNEY_CHAPTERS } from "../../domain/journeyChapters";
import { contextualAssetForSlug, BRAZIL_GUIDE_EDITION, JOURNEY_ASSET_BASE } from "../../domain/journeyAssets";
import {
  VISUAL_SLUGS, isLegacyVisualEdition, TemperatureTable, BrazilSchematicMap, MetroDiagram,
  PhraseCards, PackingChecklist, PlugDiagram, OfflineChecklist,
  WeatherOverview, PaymentMethods, TicketCompare, StepGuide,
  SafetyTips, ComfortCompare, EntryTimes, VisaCheck, PassCompare,
  EsimSetup, AtmGuide, TransportCompare, AreaCompare, TentCompare,
  CampingTips, NeighborhoodCards, GatheringHighlight,
  // Wave 3 — QA-SW
  BeachCompare, RioCompare, FloripaPlanner, NortheastDestinations,
  ClubCards, LarocHighlight, MeetupCards, BarTabGuide,
  DayItinerary, RestaurantCards, FoodCards, ShoppingCards,
  // Wave 4 — QA-A
  AirportCompare, CghRailDiagram, ShuttleCompare, StayCompare,
  DistanceCompare, ArrivalTimeline, GateChecklist, MealOptions,
  PearlsSteps, MeetupPlan, EmergencyCards,
} from "./visuals";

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
  return <GuideIndex key={slug} slug={slug!} />;
}

// ---------------------------------------------------------------------------
// Guide Index
// ---------------------------------------------------------------------------


function GuideIndex({ slug }: { slug: string }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";
  const { catalog, loading, error, search, isPreview, isOffline } = useGuide(slug);
  const { onboarding } = useOnboarding();
  const { progress } = useEditionProgress(`guide:${slug}`);
  const showSetupBanner = !onboarding?.completed;
  const PHASE_SESSION_KEY = `fp.guide.phase:${slug}`;
  const QUERY_SESSION_KEY = `fp.guide.query:${slug}`;
  const SCROLL_SESSION_KEY = `fp.guide.scroll:${slug}`;
  const { onArticleClick } = useGuideFocusRestore();

  // Persist phase, query, scroll via sessionStorage
  const [activePhase, setActivePhase] = useState<string>(() => {
    try { return sessionStorage.getItem(PHASE_SESSION_KEY) ?? "all"; } catch { return "all"; }
  });
  const [query, setQuery] = useState<string>(() => {
    try { return sessionStorage.getItem(QUERY_SESSION_KEY) ?? ""; } catch { return ""; }
  });
  useEffect(() => {
    try { sessionStorage.setItem(PHASE_SESSION_KEY, activePhase); } catch { /* noop */ }
  }, [activePhase]);

  useEffect(() => {
    try { sessionStorage.setItem(QUERY_SESSION_KEY, query); } catch { /* noop */ }
  }, [query]);

  const articles = catalog?.articles ?? [];
  const categories = catalog?.categories ?? [];

  // Scroll restoration targets the .scr#main container (provided by GuideLayout),
  // which is the actual overflow-y:auto element. Restore AFTER articles load.
  const scrollRestoredRef = useRef(false);
  useEffect(() => {
    if (!scrollRestoredRef.current && articles.length > 0) {
      try {
        const saved = sessionStorage.getItem(SCROLL_SESSION_KEY);
        const scr = document.getElementById("main");
        if (saved && scr) {
          scr.scrollTop = parseInt(saved, 10);
        }
      } catch { /* noop */ }
      scrollRestoredRef.current = true;
    }
  }, [articles.length]);

  // Save scroll on unmount — capture the element at mount time so the cleanup
  // references the CURRENT .scr#main, not a newly mounted one (key rotation).
  useEffect(() => {
    const scr = document.getElementById("main");
    return () => {
      try {
        if (scr) sessionStorage.setItem(SCROLL_SESSION_KEY, String(scr.scrollTop));
      } catch { /* noop */ }
    };
  }, []);
  const savedSlugs = progress.savedArticleSlugs;

  // Search (global, independent of phase)
  const searchResults = useMemo(() => {
    if (!query.trim()) return null;
    return search(query);
  }, [query, search]);

  const searchArticles = useMemo(() => {
    if (!searchResults) return null;
    return searchResults
      .map((r) => articles.find((a) => a.slug === r.slug))
      .filter(Boolean) as GuideArticle[];
  }, [searchResults, articles]);

  // Group articles by phase
  const articlesByPhase = useMemo(() => {
    const map = new Map<string, GuideArticle[]>();
    for (const phase of GUIDE_PHASES) {
      map.set(phase.id, []);
    }
    for (const a of articles) {
      const phase = phaseForCategory(a.categoryId);
      if (phase) {
        map.get(phase.id)!.push(a);
      }
    }
    return map;
  }, [articles]);

  // Group articles by category (for sub-grouping within phase)
  const byCategory = useMemo(() => {
    const map = new Map<string, GuideArticle[]>();
    for (const a of articles) {
      const list = map.get(a.categoryId) ?? [];
      list.push(a);
      map.set(a.categoryId, list);
    }
    return map;
  }, [articles]);

  // Saved shortcuts remain accessible; all questions appear below in phase groups.
  const featured = useMemo(() => articles.filter((a) => savedSlugs.includes(a.slug)).slice(0, 4), [articles, savedSlugs]);
  const uncategorized = articles.filter((article) => !phaseForCategory(article.categoryId));

  const hasContent = articles.length > 0;
  const isSearching = searchArticles !== null;

  // Scroll active tab into view only on user tap (not on mount).
  // Skip scroll when activePhase is "all" (the default) to avoid
  // layout shift on first render.
  const userChangedPhase = useRef(false);
  useEffect(() => {
    if (!userChangedPhase.current) return;
    const el = document.getElementById(`tab-${activePhase}`);
    if (el) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [activePhase]);

  // Active phase definition
  const currentPhase = GUIDE_PHASES.find((p) => p.id === activePhase);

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
            ⚠️ {t("guide.previewBanner")} ({slug})
          </div>
        )}

        {/* Offline indicator */}
        {isOffline && (
          <div
            style={{
              background: "var(--info, #3b82f6)", color: "#fff", padding: "8px 14px",
              borderRadius: 8, marginBottom: 12, fontSize: 13, fontWeight: 600,
              textAlign: "center", display: "flex", alignItems: "center",
              justifyContent: "center", gap: 6,
            }}
            data-testid="guide-offline-banner"
          >
            <span className="ms" style={{ fontSize: 16 }}>cloud_off</span>
            {t("guide.offlineBanner")}
          </div>
        )}

        {showSetupBanner && (
          <button
            className="glass info-note"
            style={{ marginBottom: 16, cursor: "pointer", width: "100%", textAlign: "left" }}
            onClick={() => navigate("/onboarding")}
            data-testid="guide-setup-banner"
          >
            <span className="ms" aria-hidden="true" style={{ color: "var(--accent)", fontSize: 18 }}>festival</span>
            <div>{t("guide.publicBanner")}</div>
          </button>
        )}

        {/* Hero banner — compact CTA with illustration (BR only) */}
        {hasContent && (
          <GuideHeroBanner
            slug={slug}
            hasProgress={Boolean(progress.journeyPersonaDone || progress.journeyPosition)}
            resumeChapter={JOURNEY_CHAPTERS.some(ch => ch.id === progress.journeyPosition?.chapterId) ? progress.journeyPosition?.chapterId : undefined}
            articleCount={articles.length}
            t={t}
          />
        )}

        {/* Search — always visible, global (independent of phase) */}
        {hasContent && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ position: "relative" }}>
              <span className="ms" aria-hidden="true" style={{ position: "absolute", left: 12, top: 10, fontSize: 20, color: "var(--muted)" }}>search</span>
              <input
                type="text"
                role="searchbox"
                inputMode="search"
                data-testid="guide-search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder={t("guide.searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); (e.target as HTMLInputElement).blur(); } }}
                style={{
                  width: "100%", padding: "10px 52px 10px 40px", borderRadius: 12,
                  border: "1px solid var(--border)", background: "var(--surface)",
                  fontSize: 15, color: "var(--ink)", outline: "none",
                  boxSizing: "border-box", minHeight: 44,
                }}
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  aria-label={lang === "pt" ? "Limpar pesquisa" : "Clear search"}
                  style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", padding: 4, minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <span className="ms" aria-hidden="true" style={{ fontSize: 20, color: "var(--muted)" }}>close</span>
                </button>
              )}
            </div>
          </div>
        )}

        {hasContent && !isSearching && (
          <h2 data-testid="guide-faq-heading" style={{ fontSize: 18, fontWeight: 800, margin: "0 0 6px", color: "var(--ink)" }}>{lang === "pt" ? "Perguntas frequentes" : "Frequently asked questions"}</h2>
        )}
        {/* Phase tabs — sticky, always visible when not searching */}
        {hasContent && !isSearching && (
          <div
            role="tablist"
            data-testid="guide-phase-tabs"
            style={{
              display: "flex", gap: 4, marginBottom: 16, overflowX: "auto",
              position: "sticky", top: 0, zIndex: 10,
              background: "var(--bg)", padding: "8px 0 4px",
              WebkitOverflowScrolling: "touch",
            }}
          >
            <PhaseTab
              id="tab-all"
              active={activePhase === "all"}
              onClick={() => { userChangedPhase.current = true; setActivePhase("all"); }}
              icon="apps"
              label={t("guide.allPhases")}
            />
            {GUIDE_PHASES.map((phase) => (
              <PhaseTab
                key={phase.id}
                id={`tab-${phase.id}`}
                active={activePhase === phase.id}
                onClick={() => { userChangedPhase.current = true; setActivePhase(phase.id); }}
                icon={phase.icon}
                label={t(phase.labelKey as Parameters<typeof t>[0])}
              />
            ))}
          </div>
        )}

        {/* Content area with tabpanel role */}
        <div role="tabpanel" aria-labelledby={`tab-${activePhase}`}>
        {/* Search results (global, across all phases) */}
        {isSearching ? (
          searchArticles!.length > 0 ? (
            <div data-testid="guide-search-results" aria-live="polite">
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
                {t("guide.searchResults")} ({searchArticles!.length})
              </h2>
              <ArticleList articles={searchArticles!} slug={slug} lang={lang} onArticleClick={onArticleClick} searchResults={searchResults ?? undefined} />
            </div>
          ) : (
            <div className="state" style={{ paddingTop: 32 }} data-testid="guide-no-results" aria-live="polite">
              <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>search_off</span>
              <h2>{t("guide.noResults")}</h2>
              <p>{t("guide.noResultsHint")}</p>
            </div>
          )
        ) : (
          <>
            {/* Loading / Error */}
            {loading && (
              <div className="state" style={{ paddingTop: 32 }}>
                <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>hourglass_empty</span>
                <p>{t("guide.loading")}</p>
              </div>
            )}

            {error && !loading && (
              <div className="state" style={{ paddingTop: 32 }}>
                <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>cloud_off</span>
                <p>{error}</p>
              </div>
            )}

            {/* Phase intro (when a specific phase is selected) */}
            {currentPhase && (
              <div style={{ marginBottom: 16, padding: "10px 14px", borderRadius: 8, background: "var(--surface)", fontSize: 13, lineHeight: 1.5, color: "var(--muted)" }}>
                {lang === "pt" ? currentPhase.introPt : currentPhase.introEn}
              </div>
            )}

            {/* "All" view: saved + phases */}
            {activePhase === "all" ? (
              <>
                {/* Saved */}
                {featured.length > 0 && (
                  <div style={{ marginBottom: 24 }}>
                    <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
                      {savedSlugs.length > 0 ? t("guide.saved") : t("guide.featured")}
                    </h2>
                    <ArticleList articles={featured} slug={slug} lang={lang} onArticleClick={onArticleClick} />
                  </div>
                )}
                {/* All phases with sub-categories */}
                {GUIDE_PHASES.map((phase) => {
                  const phaseArts = articlesByPhase.get(phase.id) ?? [];
                  if (phaseArts.length === 0) return null;
                  return (
                    <div key={phase.id} style={{ marginBottom: 20 }} data-testid={`guide-phase-${phase.id}`}>
                      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, color: "var(--accent)", display: "flex", alignItems: "center", gap: 6 }}>
                        <span className="ms" aria-hidden="true" style={{ fontSize: 18 }}>{phase.icon}</span>
                        {t(phase.labelKey as Parameters<typeof t>[0])}
                        <span style={{ fontSize: 12, fontWeight: 400, color: "var(--muted)" }}>({phaseArts.length})</span>
                      </h2>
                      <ArticleList articles={phaseArts} slug={slug} lang={lang} onArticleClick={onArticleClick} />
                    </div>
                  );
                })}
                {uncategorized.length > 0 && (
                  <section style={{ marginBottom: 20 }} data-testid="guide-uncategorized">
                    <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6, color: "var(--accent)" }}>{lang === "pt" ? "Outras perguntas" : "Other questions"}</h2>
                    <ArticleList articles={uncategorized} slug={slug} lang={lang} onArticleClick={onArticleClick} />
                  </section>
                )}
              </>
            ) : (
              /* Specific phase: show all articles grouped by category */
              <>
                {currentPhase && currentPhase.categoryIds.map((catId) => {
                  const catArticles = byCategory.get(catId) ?? [];
                  if (catArticles.length === 0) return null;
                  const cat = categories.find((c) => c.id === catId);
                  return (
                    <div key={catId} style={{ marginBottom: 20 }}>
                      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 6, color: "var(--accent)" }}>
                        {cat ? (cat.name[lang] || cat.name.en) : catId}
                      </h2>
                      <ArticleList articles={catArticles} slug={slug} lang={lang} onArticleClick={onArticleClick} />
                    </div>
                  );
                })}
              </>
            )}

            {/* Empty state: no published content yet */}
            {!hasContent && !loading && !error && (
              <div className="state">
                <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>auto_stories</span>
                <h2>{t("guide.title")}</h2>
                <p>{t("guide.comingSoon")}</p>
              </div>
            )}
          </>
        )}
        </div>{/* tabpanel */}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Hero banner — compact illustrated CTA at the top of the guide index.
// Image only for BR edition (from approved journey assets), neutral fallback.
// ---------------------------------------------------------------------------

const HERO_IMAGE = "ch-festival-stage.webp";

function GuideHeroBanner({ slug, hasProgress, resumeChapter, articleCount, t }: {
  slug: string; hasProgress: boolean; resumeChapter?: string; articleCount: number;
  t: TranslateFn;
}): JSX.Element {
  const isBrazil = slug === BRAZIL_GUIDE_EDITION;
  const ctaLabel = hasProgress ? t("guide.hero.continue") : t("guide.hero.start");
  const description = isBrazil
    ? t("guide.hero.descriptionBr")
    : t("guide.hero.descriptionGeneric");

  return (
    <div
      style={{ marginBottom: 14, borderRadius: 16, overflow: "hidden", background: "var(--glass)", border: "1px solid var(--border)" }}
      data-testid="guide-hero-banner"
    >
      {/* Illustration — BR edition only */}
      {isBrazil && (
        <div style={{ position: "relative", maxHeight: 110, overflow: "hidden" }}>
          <img
            src={`${JOURNEY_ASSET_BASE}/${HERO_IMAGE}`}
            alt=""
            loading="eager"
            width={640}
            height={213}
            style={{ width: "100%", height: 110, objectFit: "cover", display: "block", opacity: 0.85 }}
          />
          <div style={{
            position: "absolute", inset: 0,
            background: "linear-gradient(to bottom, transparent 40%, var(--bg) 100%)",
          }} />
        </div>
      )}

      <div style={{ padding: "12px 16px 14px" }}>
        <p style={{ fontSize: 13, lineHeight: 1.5, color: "var(--muted)", margin: "0 0 10px" }}>
          {description}
        </p>

        <Link
          to={`/f/${slug}/journey${resumeChapter ? `/${resumeChapter}` : ""}`}
          style={{
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            padding: "10px 20px", borderRadius: 12,
            background: "var(--accent)", color: "var(--bg)",
            fontWeight: 700, fontSize: 14, textDecoration: "none",
            minHeight: 44,
          }}
          data-testid="guide-hero-cta"
        >
          <span className="ms" aria-hidden="true" style={{ fontSize: 20 }}>
            {hasProgress ? "play_arrow" : "auto_stories"}
          </span>
          {ctaLabel}
        </Link>

        {/* FAQ indication */}
        {articleCount > 0 && (
          <p
            style={{
              fontSize: 12, color: "var(--muted)", textAlign: "center",
              margin: "10px 0 0", display: "flex", alignItems: "center",
              justifyContent: "center", gap: 4,
            }}
            data-testid="guide-faq-hint"
          >
            <span className="ms" aria-hidden="true" style={{ fontSize: 14 }}>expand_more</span>
            {t("guide.faq.scroll", { count: articleCount })}
          </p>
        )}
      </div>
    </div>
  );
}

/** Phase tab button — 44px min touch target, Material icon + label. */
function PhaseTab({ id, active, onClick, icon, label }: { id?: string; active: boolean; onClick: () => void; icon: string; label: string }): JSX.Element {
  return (
    <button
      id={id}
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 4, padding: "6px 12px",
        borderRadius: 20, border: active ? "2px solid var(--accent)" : "1px solid var(--border)",
        background: active ? "var(--accent)" : "var(--surface)",
        color: active ? "#fff" : "var(--ink)", fontSize: 13, fontWeight: 600,
        cursor: "pointer", whiteSpace: "nowrap", minHeight: 44, flexShrink: 0,
        transition: "all 0.15s ease",
      }}
    >
      <span className="ms" aria-hidden="true" style={{ fontSize: 16 }}>{icon}</span>
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Article list component
// ---------------------------------------------------------------------------

function ArticleList({ articles, slug, lang, onArticleClick, searchResults }: { articles: GuideArticle[]; slug: string; lang: "en" | "pt"; onArticleClick?: (slug: string) => void; searchResults?: SearchResult[] }): JSX.Element {
  const snippets = new Map(searchResults?.filter(r => r.snippet).map(r => [r.slug, r.snippet] as const));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {articles.map((a) => {
        const action = ACTION_REGISTRY[a.actionId as GuideActionId];
        const snippet = snippets.get(a.slug);
        return (
          <Link
            key={a.slug}
            to={`/f/${slug}/guide/${a.slug}`}
            state={{ fromGuide: true }}
            onClick={onArticleClick ? () => onArticleClick(a.slug) : undefined}
            style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 10, padding: "10px 4px", borderBottom: "1px solid var(--border)", minHeight: 44 }}
            data-testid={`guide-article-${a.slug}`}
          >
            <span className="ms" aria-hidden="true" style={{ fontSize: 20, color: "var(--accent)", flexShrink: 0 }}>
              {action?.icon ?? "article"}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600, fontSize: 14, color: "var(--ink)", lineHeight: 1.3 }}>
                {a.title[lang] || a.title.en}
              </span>
              <span style={{ display: "block", fontSize: 12, color: "var(--muted)", lineHeight: 1.3, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {a.summary[lang] || a.summary.en}
              </span>
              {snippet && (
                <span data-testid={`guide-search-snippet-${a.slug}`} style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 12, color: "var(--ink)", lineHeight: 1.4, marginTop: 3, overflowWrap: "anywhere" }}>
                  <strong>{lang === "pt" ? "Trecho:" : "Matched section:"}</strong> {snippet[lang] || snippet.en}
                </span>
              )}
            </span>
            <span className="ms" aria-hidden="true" style={{ color: "var(--muted)", fontSize: 18 }}>chevron_right</span>
          </Link>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Article detail view
// ---------------------------------------------------------------------------

// Remember the article's own viewport when following an in-app link. Keep a
// bounded, history-entry-scoped cache: a fresh external visit starts at top.
const articleScrollHistory = new Map<string, number>();

function GuideArticleView({ slug, articleSlug }: { slug: string; articleSlug: string }): JSX.Element {
  const t = useT();
  const { state, key } = useLocation();
  const navigationType = useNavigationType();
  const backTo = state?.fromJourney === true || state?.fromGuide === true || state?.fromGuideArticle === true
    ? undefined : `/f/${slug}/guide`;
  const { language } = useLanguage();
  const lang = language === "pt" ? "pt" : "en";
  const { catalog, articleBySlug, loading, isPreview, isOffline } = useGuide(slug);
  const { progress, saveArticle, removeArticle } = useEditionProgress(`guide:${slug}`);
  const containerRef = useRef<HTMLDivElement>(null);

  const article = articleBySlug(articleSlug);
  const hasArticle = !!article;
  const articleScrollTop = useRef(0);
  const captureArticleScroll = useCallback(() => {
    const scr = document.getElementById("main");
    if (scr) articleScrollTop.current = scr.scrollTop;
  }, []);
  // PUSH opens an article at the top; POP from a related/next article returns
  // to the actual preceding article and restores its prior reading position.
  // Journey and catalog continue to restore their own scroll independently.
  useLayoutEffect(() => {
    if (!hasArticle) return;
    const historyKey = `${key}:${slug}:${articleSlug}`;
    const scr = document.getElementById("main");
    const savedY = navigationType === "POP" ? articleScrollHistory.get(historyKey) ?? 0 : 0;
    if (scr) scr.scrollTop = savedY;
    articleScrollTop.current = savedY;
    const onScroll = () => { if (scr) articleScrollTop.current = scr.scrollTop; };
    scr?.addEventListener("scroll", onScroll, { passive: true });
    containerRef.current?.focus({ preventScroll: true });
    return () => {
      if (!scr) return;
      scr.removeEventListener("scroll", onScroll);
      // The GuideLayout remounts its scroll container per route. Its DOM
      // scrollTop may already be zero during cleanup, so use the live ref
      // (and synchronous link-click capture), never the detached element.
      articleScrollHistory.delete(historyKey);
      articleScrollHistory.set(historyKey, articleScrollTop.current);
      if (articleScrollHistory.size > 40) {
        const oldest = articleScrollHistory.keys().next().value;
        if (oldest !== undefined) articleScrollHistory.delete(oldest);
      }
    };
  }, [hasArticle, key, slug, articleSlug, navigationType]);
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
    // Existing authored templates always win; fallback visuals style the live body once.
    const reviewedLayout = reviewedFaqLayout(slug, article);
    const nextArticle = article.next ? articleBySlug(article.next) : undefined;
    const relatedArticles = relatedArticleLinks(catalog, slug, articleSlug, !isPreview);

    return (
      <>
        <StackHeader title={article.title[lang] || article.title.en} backTo={backTo} />
        <ArticleHeroImage key={slug+":"+articleSlug} editionSlug={slug} articleSlug={articleSlug} lang={lang} />
        <div ref={containerRef} tabIndex={-1} className="screen" style={{ padding: 16, outline: "none" }} data-testid="guide-article-detail">
          {/* Draft preview banner */}
          {isPreview && (
            <div
              style={{
                background: "var(--warn, #f59e0b)", color: "#000", padding: "8px 14px",
                borderRadius: 8, marginBottom: 12, fontSize: 13, fontWeight: 600, textAlign: "center",
              }}
              data-testid="guide-preview-banner"
            >
            ⚠️ {t("guide.previewBanner")} ({slug})
          </div>
        )}

          {/* Offline indicator */}
          {isOffline && (
            <div
              style={{
                background: "var(--info, #3b82f6)", color: "#fff", padding: "8px 14px",
                borderRadius: 8, marginBottom: 12, fontSize: 13, fontWeight: 600,
                textAlign: "center", display: "flex", alignItems: "center",
                justifyContent: "center", gap: 6,
              }}
              data-testid="guide-offline-banner"
            >
              <span className="ms" style={{ fontSize: 16 }}>cloud_off</span>
              {t("guide.offlineBanner")}
            </div>
          )}

          {/* Summary (the answer) */}
          <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--ink)", marginBottom: 20, fontWeight: 500 }}>
            {article.summary[lang] || article.summary.en}
          </p>

          {/* Edition-qualified visual rendering:
              - BR edition + legacy slug → hardcoded component (preserves 48 layouts)
              - Any edition + templateType set (but no legacy match) → TemplateRenderer
              - Other editions never trigger legacy visuals even if slug collides */}
          {(() => {
            const hasLegacyVisual = isLegacyVisualEdition(slug) && VISUAL_SLUGS.has(articleSlug);
            const hasTemplate = !!article.templateType && !!article.templatePayload;
            return (
              <>
                {hasTemplate && !hasLegacyVisual && (
                  <div style={{ marginBottom: 20 }}>
                    {(() => {
                      try {
                        const payload = JSON.parse(article.templatePayload!);
                        return <TemplateRenderer templateType={article.templateType as TemplateType} payload={payload} lang={lang} articleSlug={articleSlug} />;
                      } catch { return null; }
                    })()}
                  </div>
                )}
              </>
            );
          })()}

          {/* Legacy visual component (BR edition only, slug match) */}
          {isLegacyVisualEdition(slug) && VISUAL_SLUGS.has(articleSlug) && (
            <div style={{ marginBottom: 20 }}>
              {articleSlug === "temperatures" && <TemperatureTable lang={lang} />}
              {articleSlug === "location" && <BrazilSchematicMap lang={lang} />}
              {articleSlug === "gru-paulista" && <MetroDiagram route="gru-paulista" lang={lang} />}
              {articleSlug === "luz-transfer" && <MetroDiagram route="luz-transfer" lang={lang} />}
              {articleSlug === "phrases" && <PhraseCards lang={lang} />}
              {articleSlug === "packing" && <PackingChecklist lang={lang} />}
              {articleSlug === "plugs" && <PlugDiagram lang={lang} />}
              {articleSlug === "offline" && <OfflineChecklist lang={lang} />}
              {articleSlug === "weather" && <WeatherOverview lang={lang} />}
              {articleSlug === "cards" && <PaymentMethods lang={lang} />}
              {articleSlug === "social" && <TicketCompare lang={lang} />}
              {articleSlug === "personalize" && <StepGuide article="personalize" lang={lang} />}
              {articleSlug === "metro-app" && <StepGuide article="metro-app" lang={lang} />}
              {articleSlug === "luz-safety" && <SafetyTips lang={lang} />}
              {articleSlug === "comfort" && <ComfortCompare lang={lang} />}
              {articleSlug === "last-entry" && <EntryTimes lang={lang} />}
              {articleSlug === "visa" && <VisaCheck lang={lang} />}
              {articleSlug === "passes" && <PassCompare lang={lang} />}
              {articleSlug === "esim" && <EsimSetup lang={lang} />}
              {articleSlug === "atm" && <AtmGuide lang={lang} />}
              {articleSlug === "car" && <TransportCompare lang={lang} />}
              {articleSlug === "hotel-area" && <AreaCompare lang={lang} />}
              {articleSlug === "tent-package" && <TentCompare lang={lang} />}
              {articleSlug === "pitch" && <CampingTips lang={lang} />}
              {articleSlug === "sao-paulo" && <NeighborhoodCards lang={lang} />}
              {articleSlug === "gathering" && <GatheringHighlight lang={lang} />}
              {/* Wave 3 — QA-SW visuals */}
              {articleSlug === "beach" && <BeachCompare lang={lang} />}
              {articleSlug === "rio" && <RioCompare lang={lang} />}
              {articleSlug === "floripa" && <FloripaPlanner lang={lang} />}
              {articleSlug === "northeast" && <NortheastDestinations lang={lang} />}
              {articleSlug === "clubs" && <ClubCards lang={lang} />}
              {articleSlug === "laroc" && <LarocHighlight lang={lang} />}
              {articleSlug === "preparty" && <MeetupCards lang={lang} />}
              {articleSlug === "tabs" && <BarTabGuide lang={lang} />}
              {articleSlug === "day-one" && <DayItinerary article="day-one" lang={lang} />}
              {articleSlug === "day-two" && <DayItinerary article="day-two" lang={lang} />}
              {articleSlug === "dining" && <RestaurantCards lang={lang} />}
              {articleSlug === "food" && <FoodCards lang={lang} />}
              {articleSlug === "shopping" && <ShoppingCards lang={lang} />}
              {/* Wave 4 — QA-A visuals */}
              {articleSlug === "airport" && <AirportCompare lang={lang} />}
              {articleSlug === "cgh-rail" && <CghRailDiagram lang={lang} />}
              {articleSlug === "shuttle" && <ShuttleCompare lang={lang} />}
              {articleSlug === "stay" && <StayCompare lang={lang} />}
              {articleSlug === "vcp" && <DistanceCompare lang={lang} />}
              {articleSlug === "camp-arrival" && <ArrivalTimeline lang={lang} />}
              {articleSlug === "allowed" && <GateChecklist lang={lang} />}
              {articleSlug === "meals" && <MealOptions lang={lang} />}
              {articleSlug === "pearls" && <PearlsSteps lang={lang} />}
              {articleSlug === "meetup" && <MeetupPlan lang={lang} />}
              {articleSlug === "help" && <EmergencyCards lang={lang} />}
            </div>
          )}

          {/* Body blocks — collapsible when a visual or template component is present */}
          {article.blocks.length > 0 && (
            ((isLegacyVisualEdition(slug) && VISUAL_SLUGS.has(articleSlug)) || (article.templateType && article.templatePayload)) ? (
              <CollapsibleBlocks blocks={article.blocks} lang={lang} />
            ) : reviewedLayout ? (
              <ReviewedFaqBlocks blocks={article.blocks} lang={lang} layout={reviewedLayout} />
            ) : (
              article.blocks.map((block, i) => (
                <div key={i} style={{ marginBottom: 16 }}>
                  {block.heading && (
                    <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, color: "var(--accent)" }}>
                      {block.heading[lang] || block.heading.en}
                    </h2>
                  )}
                  <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--ink)" }}>
                    {block.text[lang] || block.text.en}
                  </p>
                </div>
              ))
            )
          )}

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
              <h2 style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 6, textTransform: "uppercase" }}>
                {t("guide.sources")}
              </h2>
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
                      style={{ fontSize: 12, color: "var(--accent)", wordBreak: "break-all", display: "inline-flex", alignItems: "center", minHeight: 44 }}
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
              <span className="ms" aria-hidden="true">{isSaved ? "bookmark" : "bookmark_border"}</span>
              {isSaved ? t("guide.unsave") : t("guide.save")}
            </button>
            <button className="btn btn-ghost" onClick={handleShare} data-testid="guide-share">
              <span className="ms" aria-hidden="true">share</span>
              {t("guide.share")}
            </button>
          </div>

          {/* Next / Related */}
          {(nextArticle || relatedArticles.length > 0) && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
              {nextArticle && (
                <Link
                  to={`/f/${slug}/guide/${nextArticle.slug}`}
                  state={{ fromGuideArticle: true }}
                  onClick={captureArticleScroll}
                  style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none", padding: "8px 0", minHeight: 44 }}
                  data-testid="guide-next"
                >
                  <span className="ms" aria-hidden="true" style={{ color: "var(--accent)" }}>arrow_forward</span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
                    {nextArticle.title[lang] || nextArticle.title.en}
                  </span>
                </Link>
              )}
              {relatedArticles.length > 0 && (
                <section aria-label={lang === "pt" ? "Perguntas relacionadas" : "Related questions"}>
                  <h2 style={{ fontSize: 13, color: "var(--muted)", marginTop: 10 }}>{lang === "pt" ? "Perguntas relacionadas" : "Related questions"}</h2>
                  {relatedArticles.map((relatedArticle, index) => (
                    <Link
                      key={relatedArticle.slug}
                      to={`/f/${slug}/guide/${relatedArticle.slug}`}
                      state={{ fromGuideArticle: true }}
                      onClick={captureArticleScroll}
                      style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none", padding: "8px 0", minHeight: 44 }}
                      data-testid={index === 0 ? "guide-related" : `guide-related-${relatedArticle.slug}`}
                    >
                      <span className="ms" aria-hidden="true" style={{ color: "var(--muted)" }}>link</span>
                      <span style={{ fontSize: 14, color: "var(--muted)" }}>{relatedArticle.title[lang] || relatedArticle.title.en}</span>
                    </Link>
                  ))}
                </section>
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
        <StackHeader title={testArticle.title[lang] ?? testArticle.title.en} backTo={backTo} />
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
        <StackHeader title={t("guide.title")} backTo={backTo} />
        <div className="screen">
          <div className="state" style={{ paddingTop: 40 }}>
            <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>hourglass_empty</span>
            <p>{t("guide.loading")}</p>
          </div>
        </div>
      </>
    );
  }

  // Not found
  return (
    <>
      <StackHeader title={t("guide.title")} backTo={backTo} />
      <div className="screen">
        <div className="state">
          <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>search_off</span>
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

// ---------------------------------------------------------------------------
// Article hero image — contextual asset at the top of Q&A pages
// Only shown when the article has a mapped contextual asset.
// Uses the same edition-scoped journeyAssets registry.
// ---------------------------------------------------------------------------

function ArticleHeroImage({ editionSlug, articleSlug, lang }: { editionSlug: string; articleSlug: string; lang: string }): JSX.Element | null {
  const asset = contextualAssetForSlug(articleSlug, editionSlug);
  // A first offline visit may not have the optional illustration cached.
  const [failed, setFailed] = useState(false);
  if (!asset || failed) return null;

  const alt = asset.informative
    ? (lang === "pt" ? asset.altPt : asset.altEn)
    : "";

  return (
    <div className="guide-article-hero-img">
      <img
        src={`/assets/journey/${asset.file}`}
        alt={alt}
        loading="eager"
        onError={() => setFailed(true)}
        width={640}
        height={213}
        style={{
          width: "100%",
          maxHeight: 180,
          objectFit: "cover",
          display: "block",
        }}
      />
    </div>
  );
}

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

/** Collapsible block section — used when a visual component is present to avoid duplication. */
function CollapsibleBlocks({ blocks, lang }: { blocks: GuideArticle["blocks"]; lang: "en" | "pt" }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 4 }}>
      <button
        onClick={() => setOpen(!open)}
        className="btn btn-ghost"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          width: "100%",
          justifyContent: "center",
          padding: "10px 14px",
          minHeight: 44,
          fontSize: 12,
          color: "var(--muted)",
          border: "1px solid var(--border)",
          borderRadius: 10,
        }}
      >
        <span className="ms" style={{ fontSize: 16 }}>
          {open ? "expand_less" : "expand_more"}
        </span>
        {open
          ? lang === "pt" ? "Ocultar detalhes" : "Hide details"
          : lang === "pt" ? "Ver detalhes completos" : "Show full details"}
      </button>
      {open && (
        <div style={{ marginTop: 12 }}>
          {blocks.map((block, i) => (
            <div key={i} style={{ marginBottom: 16 }}>
              {block.heading && (
                <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, color: "var(--accent)" }}>
                  {block.heading[lang] || block.heading.en}
                </h2>
              )}
              <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--ink)" }}>
                {block.text[lang] || block.text.en}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
