/**
 * "My Trip" saved articles section for the Home / Now screen.
 *
 * Shows articles the user has bookmarked in the guide, with checklist progress
 * for articles that have a checklist template. Per-edition via companion store.
 */
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useT, useLocale } from "../i18n";
import { useEditionProgress } from "../data/companionStore";
import { useGuide } from "../data/useGuide";
import type { GuideArticle } from "../domain/guide";

/** Checklist localStorage prefix — matches ChecklistTemplate.tsx */
const CHECKLIST_PREFIX = "festpilot-checklist-";

interface ChecklistProgress {
  done: number;
  total: number;
}

/** Read checklist progress from localStorage (same keys as ChecklistTemplate). */
function readChecklistProgress(storageKey: string, payload: string): ChecklistProgress {
  try {
    const data = JSON.parse(payload) as { categories?: { items: unknown[] }[] };
    if (!data.categories) return { done: 0, total: 0 };
    const total = data.categories.reduce((s, c) => s + (c.items?.length ?? 0), 0);
    const raw = localStorage.getItem(`${CHECKLIST_PREFIX}${storageKey}`);
    if (!raw) return { done: 0, total };
    const checked = JSON.parse(raw) as string[];
    return { done: Math.min(checked.length, total), total };
  } catch {
    return { done: 0, total: 0 };
  }
}

interface SavedArticle {
  slug: string;
  title: string;
  categoryId: string;
  checklist: ChecklistProgress | null;
}

export interface SavedArticlesSectionProps {
  editionSlug: string;
}

export function SavedArticlesSection({ editionSlug }: SavedArticlesSectionProps): JSX.Element | null {
  const navigate = useNavigate();
  const t = useT();
  const locale = useLocale();
  const { progress } = useEditionProgress(`guide:${editionSlug}`);
  const { catalog, loading: catalogLoading } = useGuide(editionSlug);

  const savedSlugs = progress.savedArticleSlugs;

  const articles = useMemo<SavedArticle[]>(() => {
    if (!catalog || savedSlugs.length === 0) return [];

    const bySlug = new Map<string, GuideArticle>();
    for (const a of catalog.articles) bySlug.set(a.slug, a);

    return savedSlugs
      .map((slug) => {
        const a = bySlug.get(slug);
        if (!a) return null;

        const titleText = locale === "pt" ? a.title.pt : a.title.en;
        let checklist: ChecklistProgress | null = null;

        if (a.templateType === "checklist" && a.templatePayload) {
          try {
            const payload = JSON.parse(a.templatePayload) as { storageKey?: string };
            if (payload.storageKey) {
              checklist = readChecklistProgress(payload.storageKey, a.templatePayload);
            }
          } catch { /* skip */ }
        }

        return { slug, title: titleText, categoryId: a.categoryId, checklist };
      })
      .filter((a): a is SavedArticle => a !== null);
  }, [catalog, savedSlugs, locale]);

  // Total checklist progress across all saved articles
  const totalProgress = useMemo(() => {
    let done = 0;
    let total = 0;
    for (const a of articles) {
      if (a.checklist) {
        done += a.checklist.done;
        total += a.checklist.total;
      }
    }
    return { done, total };
  }, [articles]);

  if (savedSlugs.length === 0) {
    return (
      <section className="card saved-articles-section saved-articles-empty" aria-label={t("savedArticles.title")}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span className="ms" aria-hidden="true" style={{ fontSize: 20, color: "var(--accent)" }}>bookmark_border</span>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{t("savedArticles.title")}</h3>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
          {t("savedArticles.empty")}
        </p>
      </section>
    );
  }

  // Catalog still loading — show minimal skeleton with count hint
  if (catalogLoading && articles.length === 0) {
    return (
      <section className="card saved-articles-section saved-articles-loading" aria-label={t("savedArticles.title")} aria-busy="true">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span className="ms" aria-hidden="true" style={{ fontSize: 20, color: "var(--accent)" }}>bookmark</span>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{t("savedArticles.title")}</h3>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {savedSlugs.slice(0, 3).map((_, i) => (
            <div
              key={i}
              style={{
                height: 44, borderRadius: 8,
                background: "var(--glass)", border: "1px solid var(--border)",
                animation: "skel-pulse 1.5s ease-in-out infinite",
              }}
            />
          ))}
        </div>
      </section>
    );
  }

  const pct = totalProgress.total > 0 ? Math.round((totalProgress.done / totalProgress.total) * 100) : 0;

  return (
    <section className="card saved-articles-section" aria-label={t("savedArticles.title")}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className="ms" aria-hidden="true" style={{ fontSize: 20, color: "var(--accent)" }}>bookmark</span>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{t("savedArticles.title")}</h3>
        </div>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>
          {articles.length} {articles.length === 1 ? t("savedArticles.article") : t("savedArticles.articles")}
        </span>
      </div>

      {/* Overall progress bar (checklist items across all saved) */}
      {totalProgress.total > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
            <span>{totalProgress.done}/{totalProgress.total} {t("savedArticles.items")}</span>
            <span>{pct}%</span>
          </div>
          <div
            style={{ height: 4, borderRadius: 2, background: "var(--border)", overflow: "hidden" }}
            role="progressbar"
            aria-valuenow={totalProgress.done}
            aria-valuemin={0}
            aria-valuemax={totalProgress.total}
          >
            <div style={{
              height: "100%",
              width: `${pct}%`,
              background: totalProgress.done === totalProgress.total ? "#2db6a6" : "var(--accent)",
              borderRadius: 2,
              transition: "width 0.3s ease",
            }} />
          </div>
        </div>
      )}

      {/* Article list */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {articles.map((a) => (
          <button
            key={a.slug}
            className="saved-article-item"
            onClick={() => navigate(`/f/${editionSlug}/guide/${a.slug}`)}
            style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "10px 12px", borderRadius: 8,
              background: "var(--glass)", border: "1px solid var(--border)",
              cursor: "pointer", textAlign: "left", width: "100%",
              minHeight: 44,
            }}
          >
            <span style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500, flex: 1, marginRight: 8 }}>
              {a.title}
            </span>
            {a.checklist && a.checklist.total > 0 && (
              <span style={{
                fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
                color: a.checklist.done === a.checklist.total ? "#2db6a6" : "var(--accent)",
              }}>
                {a.checklist.done}/{a.checklist.total}
                {a.checklist.done === a.checklist.total && " ✓"}
              </span>
            )}
            <span className="ms" aria-hidden="true" style={{ fontSize: 16, color: "var(--muted)", marginLeft: 4 }}>
              chevron_right
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
