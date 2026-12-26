/**
 * Journey Mode — main entry point.
 *
 * Routes:
 *   /f/:slug/journey          → journey view (all chapters)
 *   /f/:slug/journey/:chapter → jump to a specific chapter
 *
 * Renders the same guide catalog data as GuideScreen, but in a narrative
 * chronological layout with persona-based personalization, chapter covers,
 * and two modes (Essential / Complete).
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useParams, useNavigate, useLocation, useNavigationType } from "react-router-dom";
import { useT } from "../../i18n";
import { useLanguage } from "../../app/settings";
import { useGuide } from "../../data/useGuide";
import { useEditionProgress, type JourneyMode } from "../../data/companionStore";
import { JOURNEY_CHAPTERS, ASSIGNED_SLUGS, SAFETY_SLUGS, essentialPreview, chapterForCategory, type JourneyChapter } from "../../domain/journeyChapters";
import { DEFAULT_PERSONA, shouldCollapseChapter, badgeFor, BADGE_COLORS, BADGE_LABELS, type JourneyPersona } from "../../domain/journeyPersona";
import { tierForArticle } from "../../domain/journeyAssets";
import type { GuideArticle } from "../../domain/guide";
import { JourneyChapterBar } from "./JourneyChapterBar";
import { JourneyIndexDrawer } from "./JourneyIndexDrawer";
import { JourneyPersonaPanel } from "./JourneyPersonaPanel";
import { JourneyChapterCover } from "./JourneyChapterCover";
import { JourneyArticleCard } from "./JourneyArticleCard";
import { JourneyResumeFab } from "./JourneyResumeFab";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const HEADER_HEIGHT = 56;
const CHAPTER_BAR_HEIGHT = 48;
const STICKY_OFFSET = HEADER_HEIGHT + CHAPTER_BAR_HEIGHT;
const ESSENTIAL_PREVIEW_COUNT = 5;
interface ReturnSnapshot { chapterId: string; scrollY: number; expandedIds: string[] }
const snapshotKey = (slug: string, locationKey: string) => `fp.journey.return:${slug}:${locationKey}`;
function readReturnSnapshot(slug: string, locationKey: string): ReturnSnapshot | null {
  try {
    const raw = sessionStorage.getItem(snapshotKey(slug, locationKey));
    const value = raw ? JSON.parse(raw) : null;
    if (!value || !Number.isFinite(value.scrollY) || value.scrollY < 0 ||
        !JOURNEY_CHAPTERS.some(c => c.id === value.chapterId) || !Array.isArray(value.expandedIds)) return null;
    return { chapterId: value.chapterId, scrollY: value.scrollY,
      expandedIds: value.expandedIds.filter((id: unknown) => JOURNEY_CHAPTERS.some(c => c.id === id)) };
  } catch { return null; }
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function JourneyScreen(): JSX.Element {
  const { slug, chapter: chapterParam } = useParams<{ slug: string; chapter?: string }>();
  const editionSlug = slug ?? "";
  const location = useLocation();
  const navigationType = useNavigationType();
  const [returnSnapshot] = useState(() => navigationType === "POP" ? readReturnSnapshot(editionSlug, location.key) : null);
  const t = useT();
  const { language } = useLanguage();
  const lang = (language === "pt" ? "pt" : "en") as "en" | "pt";

  const { catalog, loading, error, isOffline } = useGuide(editionSlug);
  const {
    progress, setJourney, setPersona, setPosition, setPersonaDone,
  } = useEditionProgress(`guide:${editionSlug}`);

  // Mode state
  const mode: JourneyMode = progress.journeyMode ?? "essential";
  const persona: JourneyPersona = progress.journeyPersona ?? DEFAULT_PERSONA;
  const personaDone = progress.journeyPersonaDone ?? false;
  const badge = badgeFor(persona);

  // UI state
  const [showPersona, setShowPersona] = useState(!personaDone);
  const [showIndex, setShowIndex] = useState(false);
  const [activeChapter, setActiveChapter] = useState<string>(returnSnapshot?.chapterId ?? chapterParam ?? "prep");
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(() => new Set(returnSnapshot?.expandedIds ?? []));
  const restored = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chapterRefs = useRef<Map<string, HTMLElement>>(new Map());
  // Live ref: updated on EVERY scroll event so cleanup/capture never reads a stale DOM value.
  const lastScrollTopRef = useRef(0);
  const activeChapterRef = useRef(activeChapter);
  activeChapterRef.current = activeChapter;

  // Articles grouped by chapter — slug-first, categoryId fallback
  const articles = catalog?.articles ?? [];
  const articlesByChapter = useMemo(() => {
    const map = new Map<string, GuideArticle[]>();
    for (const ch of JOURNEY_CHAPTERS) {
      map.set(ch.id, []);
    }

    for (const article of articles) {
      // 1. Try explicit slug assignment
      const chBySlugs = JOURNEY_CHAPTERS.find((ch) => ch.slugs.includes(article.slug));
      if (chBySlugs) {
        map.get(chBySlugs.id)!.push(article);
        continue;
      }

      // 2. Fallback: match by categoryId (for articles not in any slug list)
      if (!ASSIGNED_SLUGS.has(article.slug)) {
        const chByCat = chapterForCategory(article.categoryId);
        if (chByCat) {
          map.get(chByCat.id)!.push(article);
          continue;
        }
      }

      // 3. Catch-all: append to last chapter
      const last = JOURNEY_CHAPTERS[JOURNEY_CHAPTERS.length - 1];
      map.get(last.id)!.push(article);
    }

    // Sort each chapter's articles by the slug order defined in the chapter
    for (const ch of JOURNEY_CHAPTERS) {
      const chArticles = map.get(ch.id)!;
      chArticles.sort((a, b) => {
        const ia = ch.slugs.indexOf(a.slug);
        const ib = ch.slugs.indexOf(b.slug);
        // Slugs in the list first, in order; unmatched after
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    }

    return map;
  }, [articles]);

  // Total tips count
  const totalTips = articles.length;

  // Scroll to chapter (fixes N2: compensate sticky header)
  const scrollToChapter = useCallback((chapterId: string) => {
    const el = chapterRefs.current.get(chapterId);
    if (!el) return;
    const container = scrollRef.current;
    if (!container) return;
    const top = el.offsetTop - STICKY_OFFSET;
    container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    setActiveChapter(chapterId);
    setShowIndex(false);
  }, []);

  // Jump to chapter from URL param
  useEffect(() => {
    if (!returnSnapshot && chapterParam && chapterRefs.current.has(chapterParam)) {
      requestAnimationFrame(() => scrollToChapter(chapterParam));
    }
  }, [chapterParam, scrollToChapter, articles.length, returnSnapshot]);

  // Restore only the history entry that actually opened an article. The
  // chapter layout (including expanded sections) is restored before painting.
  useLayoutEffect(() => {
    if (restored.current || !returnSnapshot || !articles.length || !scrollRef.current) return;
    const container = scrollRef.current;
    restored.current = true;
    container.scrollTop = returnSnapshot.scrollY;
    const frame = requestAnimationFrame(() => {
      container.scrollTop = returnSnapshot.scrollY;
    });
    return () => cancelAnimationFrame(frame);
  }, [returnSnapshot, articles.length]);

  // IntersectionObserver for active chapter tracking
  useEffect(() => {
    const container = scrollRef.current;
    if (!container || articles.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute("data-chapter-id");
            if (id) setActiveChapter(id);
          }
        }
      },
      {
        root: container,
        rootMargin: `-${STICKY_OFFSET}px 0px -60% 0px`,
        threshold: 0,
      },
    );

    for (const [, el] of chapterRefs.current) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [articles.length]);

  // Scroll position tracking — uses a direct DOM listener (not React onScroll)
  // so it re-registers when the scroll container appears (articles.length dep).
  // The ref-based approach avoids stale scrollTop reads that caused the original
  // regression (scrollRef.current.scrollTop could be 330 when visible scroll was 3241).
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    let timeout: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      lastScrollTopRef.current = container.scrollTop;
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        setPosition({ chapterId: activeChapterRef.current, scrollY: lastScrollTopRef.current });
      }, 300);
    };
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearTimeout(timeout); container.removeEventListener("scroll", onScroll); };
  }, [articles.length, setPosition]);

  // Flush on unmount: save lastScrollTopRef (not DOM, which may be reset by React).
  useEffect(() => {
    return () => {
      if (lastScrollTopRef.current <= 0) return;
      setPosition({ chapterId: activeChapterRef.current, scrollY: lastScrollTopRef.current });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setPosition]);

  const captureArticleReturn = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element | null)?.closest("a[href]");
    if (!anchor || !anchor.getAttribute("href")?.startsWith(`/f/${editionSlug}/guide/`)) return;
    // Read from lastScrollTopRef (always current), NOT scrollRef.current.scrollTop.
    const scrollY = lastScrollTopRef.current || scrollRef.current?.scrollTop || 0;
    const snapshot = { chapterId: activeChapterRef.current, scrollY, expandedIds: Array.from(expandedChapters) };
    try { sessionStorage.setItem(snapshotKey(editionSlug, location.key), JSON.stringify(snapshot)); } catch { /* Resume remains available */ }
    setPosition({ chapterId: snapshot.chapterId, scrollY: snapshot.scrollY });
  };

  // Resume from saved position
  const handleResume = useCallback(() => {
    const pos = progress.journeyPosition;
    if (pos) {
      scrollToChapter(pos.chapterId);
    }
  }, [progress.journeyPosition, scrollToChapter]);

  // Persona submit
  const handlePersonaSubmit = useCallback((p: JourneyPersona) => {
    setPersona(p);
    setPersonaDone(true);
    setShowPersona(false);
    // Focus first chapter after persona closes (fix T8)
    requestAnimationFrame(() => {
      const firstCh = chapterRefs.current.get("prep");
      if (firstCh) firstCh.focus({ preventScroll: true });
    });
  }, [setPersona, setPersonaDone]);

  // Persona skip
  const handlePersonaSkip = useCallback(() => {
    setPersonaDone(true);
    setShowPersona(false);
    requestAnimationFrame(() => {
      const firstCh = chapterRefs.current.get("prep");
      if (firstCh) firstCh.focus({ preventScroll: true });
    });
  }, [setPersonaDone]);

  // Register chapter ref
  const setChapterRef = useCallback((id: string, el: HTMLElement | null) => {
    if (el) chapterRefs.current.set(id, el);
    else chapterRefs.current.delete(id);
  }, []);

  // Loading state
  if (loading && articles.length === 0) {
    return (
      <div className="journey-shell">
        <JourneyHeader slug={editionSlug} t={t} />
        <div className="journey-loading">
          <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>hourglass_empty</span>
          <p>{t("guide.loading")}</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error && articles.length === 0) {
    return (
      <div className="journey-shell">
        <JourneyHeader slug={editionSlug} t={t} />
        <div className="journey-loading">
          <span className="ms" aria-hidden="true" style={{ fontSize: 48 }}>cloud_off</span>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="journey-shell">
      {/* Header */}
      <JourneyHeader slug={editionSlug} t={t}>
        {/* Badge */}
        {personaDone && (
          <button
            className="journey-badge"
            style={{ background: BADGE_COLORS[badge].bg, color: BADGE_COLORS[badge].text }}
            onClick={() => setShowPersona(true)}
            aria-label={t("journey.editPersona")}
          >
            <span className="ms" style={{ fontSize: 14 }}>
              {badge === "dv" ? "camping" : badge === "hotel" ? "hotel" : "help_outline"}
            </span>
            {BADGE_LABELS[badge][lang]}
          </button>
        )}
      </JourneyHeader>

      {/* Chapter bar (sticky below header) */}
      <JourneyChapterBar
        chapters={JOURNEY_CHAPTERS}
        activeChapter={activeChapter}
        articlesByChapter={articlesByChapter}
        onChapterClick={scrollToChapter}
        onIndexClick={() => setShowIndex(true)}
        t={t}
      />

      {/* Scroll container */}
      <div ref={scrollRef} className="journey-scroll" id="main" onClickCapture={captureArticleReturn}>
        {/* Mode toggle */}
        <div className="journey-mode-bar">
          <div className="journey-mode-toggle" role="radiogroup" aria-label={t("journey.title")}>
            <button
              role="radio"
              aria-checked={mode === "essential"}
              className={`journey-mode-btn ${mode === "essential" ? "active" : ""}`}
              onClick={() => setJourney("essential")}
            >
              {t("journey.modeEssential")}
            </button>
            <button
              role="radio"
              aria-checked={mode === "complete"}
              className={`journey-mode-btn ${mode === "complete" ? "active" : ""}`}
              onClick={() => setJourney("complete")}
            >
              {t("journey.modeComplete")}
            </button>
          </div>
          <span className="journey-chapter-count">
            {t("journey.chapterOf", { current: JOURNEY_CHAPTERS.findIndex((c) => c.id === activeChapter) + 1, total: JOURNEY_CHAPTERS.length })}
          </span>
        </div>

        {/* Offline banner */}
        {isOffline && (
          <div className="journey-offline-banner">
            <span className="ms" style={{ fontSize: 16 }}>cloud_off</span>
            {t("guide.offlineBanner")}
          </div>
        )}

        {/* Persona panel (shown on first visit or edit) */}
        {showPersona && (
          <JourneyPersonaPanel
            persona={persona}
            onSubmit={handlePersonaSubmit}
            onSkip={handlePersonaSkip}
            t={t}
          />
        )}

        {/* Chapters */}
        {JOURNEY_CHAPTERS.map((ch) => {
          const chArticles = articlesByChapter.get(ch.id) ?? [];
          const collapseReason = mode === "essential"
            ? shouldCollapseChapter(ch.id, ch.collapseField, ch.collapseReasonKey, persona)
            : null;

          return (
            <ChapterSection
              key={ch.id}
              chapter={ch}
              articles={chArticles}
              slug={editionSlug}
              lang={lang}
              t={t}
              mode={mode}
              collapseReason={collapseReason}
              previewCount={ESSENTIAL_PREVIEW_COUNT}
              setRef={(el) => setChapterRef(ch.id, el)}
              expanded={expandedChapters.has(ch.id)}
              onExpand={() => setExpandedChapters(old => new Set([...old, ch.id]))}
              onCollapse={() => setExpandedChapters(old => { const next = new Set(old); next.delete(ch.id); return next; })}
            />
          );
        })}

        {/* Footer */}
        <div className="journey-footer">
          <span className="ms" style={{ fontSize: 24, color: "var(--accent)" }}>auto_stories</span>
          <p>{t("journey.tipCount", { count: totalTips })}</p>
        </div>
      </div>

      {/* Index drawer */}
      {showIndex && (
        <JourneyIndexDrawer
          chapters={JOURNEY_CHAPTERS}
          articlesByChapter={articlesByChapter}
          activeChapter={activeChapter}
          onChapterClick={scrollToChapter}
          onClose={() => setShowIndex(false)}
          t={t}
        />
      )}

      {/* Resume FAB */}
      {progress.journeyPosition && (
        <JourneyResumeFab onResume={handleResume} t={t} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

function JourneyHeader({
  slug, t, children,
}: {
  slug: string;
  t: ReturnType<typeof useT>;
  children?: React.ReactNode;
}): JSX.Element {
  const navigate = useNavigate();
  return (
    <header className="journey-header">
      <button
        className="journey-header-back"
        onClick={() => navigate(`/f/${slug}/guide`)}
        aria-label="Back"
      >
        <span className="ms">arrow_back</span>
      </button>
      <h1 className="journey-header-title poster">{t("journey.title")}</h1>
      <div className="journey-header-actions">{children}</div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Chapter section
// ---------------------------------------------------------------------------

function ChapterSection({
  chapter, articles, slug, lang, t, mode, collapseReason, previewCount, setRef, expanded, onExpand, onCollapse,
}: {
  chapter: JourneyChapter;
  articles: GuideArticle[];
  slug: string;
  lang: "en" | "pt";
  t: ReturnType<typeof useT>;
  mode: JourneyMode;
  collapseReason: string | null;
  previewCount: number;
  setRef: (el: HTMLElement | null) => void;
  expanded: boolean; onExpand: () => void; onCollapse: () => void;
}): JSX.Element {
  const isCollapsed = !!collapseReason && !expanded;
  const isEmpty = articles.length === 0;

  // In Essential mode, show limited articles; in Complete or expanded, show all
  const visibleArticles = (mode === "essential" && !expanded)
    ? essentialPreview(articles, previewCount, isCollapsed)
    : articles;

  const hasMore = mode === "essential" && !expanded && visibleArticles.length < articles.length;

  return (
    <section
      ref={setRef}
      data-chapter-id={chapter.id}
      className="journey-chapter"
      tabIndex={-1}
      aria-label={t(chapter.titleKey as Parameters<typeof t>[0])}
    >
      {/* Chapter cover */}
      <JourneyChapterCover chapter={chapter} t={t} />

      {/* Chapter content — narrative flow */}
      <div className="journey-chapter-body">
        {/* Editorial intro paragraph — sets narrative context */}
        {!isEmpty && (
          <p className="journey-chapter-intro">
            {t(`journey.ch.${chapter.id}.intro` as Parameters<typeof t>[0])}
          </p>
        )}

        {/* Empty chapter (e.g. CH-7 exit with no published articles) */}
        {isEmpty ? (
          <div className="journey-empty-chapter">
            <span className="ms" style={{ fontSize: 24, color: "var(--journey-secondary)" }}>
              {chapter.icon}
            </span>
            <p className="journey-empty-text">
              {lang === "pt"
                ? "Conteúdo em preparação — dicas de retorno em breve."
                : "Content in preparation — departure tips coming soon."}
            </p>
          </div>
        ) : (
          <>
            {/* Narrative flow: hero articles with photos + summary flow */}
            <div className="journey-articles journey-narrative">
              {visibleArticles.map((article) => (
                <JourneyArticleCard
                  key={article.slug}
                  article={article}
                  slug={slug}
                  lang={lang}
                  tier={tierForArticle(article.slug, articles.findIndex(a => a.slug === article.slug), SAFETY_SLUGS.has(article.slug), slug)}
                />
              ))}
            </div>

            {/* "See all" button in Essential mode */}
            {isCollapsed && hasMore ? (
              <div className="journey-collapsed">
                <p className="journey-collapsed-reason">
                  {t(collapseReason as Parameters<typeof t>[0], { count: articles.length })}
                </p>
                <button className="btn journey-expand-btn" onClick={onExpand}>
                  <span className="ms" style={{ fontSize: 18 }}>expand_more</span>
                  {t("journey.expandCollapsed", { count: articles.length })}
                </button>
              </div>
            ) : hasMore && (
              <button className="btn journey-see-all-btn" onClick={onExpand}>
                {t("journey.seeAll", { count: articles.length })}
                <span className="ms" style={{ fontSize: 18 }}>expand_more</span>
              </button>
            )}

            {/* Collapse button after expanding */}
            {expanded && collapseReason && (
              <button
                className="btn btn-ghost journey-collapse-btn"
                onClick={onCollapse}
              >
                <span className="ms" style={{ fontSize: 18 }}>expand_less</span>
                {t("journey.collapseSection")}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
