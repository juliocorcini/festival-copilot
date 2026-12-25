/**
 * Admin guide editorial review screen.
 *
 * Shows all articles (including drafts) for a guide edition, with:
 * - Category grouping and counts
 * - Per-article status badge (draft/review/approved)
 * - Bilingual content preview (EN/PT)
 * - Search/filter
 * - Detail panel: full content, sources, validity, revision, actions
 * - Status actions: approve / retire / restore (CAS with expectedRevision)
 * - Valid_until editor
 * - PREVIEW badge — clearly marks all content as unpublished drafts
 *
 * Data fetched from GET /admin/guides/:editionSlug (includeAll=true, no-store).
 * No auto-approval — every status change is explicit and CAS-guarded.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { adminGet, adminSend } from "./adminApi";
import { AdminHeader, AdminLoading, AdminErrorState } from "./AdminUi";

// --- Types matching the server PublicGuideCatalog shape (with drafts included) ---

interface GuideSource {
  url: string;
}

interface GuideBlock {
  heading?: { en: string; pt: string };
  text: { en: string; pt: string };
}

interface GuideArticle {
  slug: string;
  category: string;
  title: { en: string; pt: string };
  summary: { en: string; pt: string };
  summaryKind: string;
  status: string;
  keywords: string | null;
  action: string;
  blocks: GuideBlock[];
  callout?: { kind: string; title: { en: string; pt: string }; text: { en: string; pt: string } };
  pageContent?: { en: string; pt: string };
  sourceIds: string[];
  related: string | null;
  next: string | null;
  revision: number;
  validUntil: string | null;
}

interface GuideCategory {
  id: string;
  name: { en: string; pt: string };
}

interface GuideCatalog {
  edition: string;
  revision: number;
  categories: GuideCategory[];
  articles: GuideArticle[];
  sources: Record<string, GuideSource>;
}

// --- Component ---

type Lang = "en" | "pt";

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  draft: { label: "DRAFT", color: "#888" },
  review: { label: "REVIEW", color: "#c8a020" },
  approved: { label: "APPROVED", color: "#2a8" },
};

/** CAS test fixture slugs — excluded from canonical article counts and default view. */
const CAS_FIXTURE_PREFIXES = ["cas-"];
function isCasFixture(slug: string): boolean {
  return CAS_FIXTURE_PREFIXES.some((p) => slug.startsWith(p));
}

interface EditionOption { slug: string; revision: number; updatedAtUtc: string }

export function AdminGuideScreen(): JSX.Element {
  const [editions, setEditions] = useState<EditionOption[]>([]);
  const [edition, setEdition] = useState<string>("");
  const [catalog, setCatalog] = useState<GuideCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [showCas, setShowCas] = useState(false);

  // Load available editions on mount
  useEffect(() => {
    adminGet<{ editions: { slug: string; revision: number; updatedAtUtc: string }[] }>("/guide-editions")
      .then((data) => {
        setEditions(data.editions);
        if (data.editions.length > 0 && !edition) setEdition(data.editions[0].slug);
      })
      .catch(() => { /* editions fetch failed — user can type manually */ });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCatalog = useCallback(async () => {
    if (!edition) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminGet<GuideCatalog>(`/guides/${edition}`);
      setCatalog(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load guide");
    } finally {
      setLoading(false);
    }
  }, [edition]);

  useEffect(() => { void loadCatalog(); }, [loadCatalog]);

  const catMap = useMemo(() => {
    const m = new Map<string, GuideCategory>();
    for (const c of catalog?.categories ?? []) m.set(c.id, c);
    return m;
  }, [catalog]);

  // Separate canonical articles from CAS test fixtures
  const canonicalArticles = useMemo(() =>
    (catalog?.articles ?? []).filter((a) => !isCasFixture(a.slug)),
  [catalog]);

  const casArticles = useMemo(() =>
    (catalog?.articles ?? []).filter((a) => isCasFixture(a.slug)),
  [catalog]);

  const displayArticles = showCas ? (catalog?.articles ?? []) : canonicalArticles;

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return displayArticles;
    return displayArticles.filter((a) =>
      a.title.en.toLowerCase().includes(q) ||
      a.title.pt.toLowerCase().includes(q) ||
      a.slug.includes(q) ||
      (a.keywords ?? "").toLowerCase().includes(q)
    );
  }, [displayArticles, search]);

  const statusCounts = useMemo(() => {
    const c = { draft: 0, review: 0, approved: 0, total: 0 };
    for (const a of canonicalArticles) {
      c.total++;
      if (a.status in c) (c as Record<string, number>)[a.status]++;
    }
    return c;
  }, [canonicalArticles]);

  const selected = useMemo(() => {
    if (!selectedSlug || !catalog) return null;
    return catalog.articles.find((a) => a.slug === selectedSlug) ?? null;
  }, [selectedSlug, catalog]);

  const doAction = async (slug: string, action: string, revision: number): Promise<void> => {
    setBusy(true);
    setActionMsg(null);
    try {
      await adminSend(`/guides/${edition}/articles/${slug}/${action}`, "POST", { expectedRevision: revision });
      setActionMsg(`✓ ${action} applied to ${slug}`);
      await loadCatalog();
    } catch (err: unknown) {
      setActionMsg(`✗ ${err instanceof Error ? err.message : "failed"}`);
    } finally {
      setBusy(false);
    }
  };

  const doSetValidUntil = async (slug: string, revision: number, validUntil: string | null): Promise<void> => {
    setBusy(true);
    setActionMsg(null);
    try {
      await adminSend(`/guides/${edition}/articles/${slug}`, "PUT", { expectedRevision: revision, validUntil });
      setActionMsg(`✓ valid_until updated for ${slug}`);
      await loadCatalog();
    } catch (err: unknown) {
      setActionMsg(`✗ ${err instanceof Error ? err.message : "failed"}`);
    } finally {
      setBusy(false);
    }
  };

  if (!edition && !loading) return <AdminErrorState message="No guide editions found" />;
  if (loading) return <AdminLoading />;
  if (error) return <AdminErrorState message={error} />;
  if (!catalog) return <AdminErrorState message="No catalog data" />;

  return (
    <div>
      <AdminHeader
        eyebrow="Editorial"
        title="Guide review"
        action={
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="pill" style={{ background: "#c8a020", color: "#000" }}>
              ⚠ PREVIEW — not published
            </span>
            <button className="btn btn-ghost btn-sm" onClick={() => setLang(lang === "en" ? "pt" : "en")}>
              {lang === "en" ? "🇬🇧 EN" : "🇧🇷 PT"}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => void loadCatalog()}>↻ Refresh</button>
          </div>
        }
      />

      {/* Edition selector */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>Edition:</label>
        <select
          value={edition}
          onChange={(e) => { setEdition(e.target.value); setSelectedSlug(null); }}
          style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)", fontSize: 13 }}
        >
          {editions.map((ed) => (
            <option key={ed.slug} value={ed.slug}>{ed.slug} (rev {ed.revision})</option>
          ))}
        </select>
        <label style={{ fontSize: 12, cursor: "pointer", color: "var(--ink-sub)" }}>
          <input type="checkbox" checked={showCas} onChange={(e) => setShowCas(e.target.checked)} style={{ marginRight: 4 }} />
          Show CAS fixtures ({casArticles.length})
        </label>
      </div>

      {/* Stats bar — canonical articles only */}
      <div style={{ display: "flex", gap: 16, padding: "8px 0", fontSize: 13, color: "var(--ink-sub)", flexWrap: "wrap" }}>
        <span>Canonical: <b>{statusCounts.total}</b></span>
        <span style={{ color: "#888" }}>Draft: <b>{statusCounts.draft}</b></span>
        <span style={{ color: "#c8a020" }}>Review: <b>{statusCounts.review}</b></span>
        <span style={{ color: "#2a8" }}>Approved: <b>{statusCounts.approved}</b></span>
        <span>Categories: <b>{catalog.categories.length}</b></span>
        <span>Sources: <b>{Object.keys(catalog.sources).length}</b></span>
        {casArticles.length > 0 && <span style={{ color: "#666" }}>CAS fixtures: {casArticles.length}</span>}
      </div>

      {/* Search */}
      <input
        type="search"
        placeholder="Search articles by title, slug, or keyword…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ width: "100%", padding: "8px 12px", marginBottom: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)" }}
      />

      {actionMsg && (
        <div style={{ padding: "8px 12px", marginBottom: 12, borderRadius: 8, background: actionMsg.startsWith("✓") ? "#1a3" : "#c33", color: "#fff", fontSize: 13 }}>
          {actionMsg}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 1fr" : "1fr", gap: 16 }}>
        {/* Article list */}
        <div>
          {filtered.length === 0 && <p style={{ color: "var(--ink-sub)" }}>No articles match "{search}"</p>}
          {filtered.map((a) => {
            const cat = catMap.get(a.category);
            const badge = STATUS_BADGE[a.status] ?? STATUS_BADGE.draft;
            const isSelected = a.slug === selectedSlug;
            return (
              <div
                key={a.slug}
                data-testid={`guide-admin-row-${a.slug}`}
                onClick={() => setSelectedSlug(isSelected ? null : a.slug)}
                style={{
                  padding: "10px 14px",
                  marginBottom: 6,
                  borderRadius: 8,
                  border: isSelected ? "2px solid var(--accent)" : "1px solid var(--border)",
                  background: isSelected ? "var(--glass-active, rgba(255,255,255,0.08))" : "var(--glass)",
                  cursor: "pointer",
                  fontSize: 13,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 600 }}>{lang === "pt" ? a.title.pt : a.title.en}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: badge.color, textTransform: "uppercase" }}>{badge.label}</span>
                </div>
                <div style={{ fontSize: 11, color: "var(--ink-sub)", marginTop: 2 }}>
                  {cat ? (lang === "pt" ? cat.name.pt : cat.name.en) : a.category} · {a.slug} · rev {a.revision} · {a.blocks.length} blocks
                  {a.validUntil && <> · expires {a.validUntil.substring(0, 10)}</>}
                </div>
              </div>
            );
          })}
        </div>

        {/* Detail panel */}
        {selected && (
          <ArticleDetail
            article={selected}
            lang={lang}
            sources={catalog.sources}
            catMap={catMap}
            busy={busy}
            onAction={doAction}
            onSetValidUntil={doSetValidUntil}
          />
        )}
      </div>
    </div>
  );
}

function ArticleDetail({
  article: a,
  lang,
  sources,
  catMap,
  busy,
  onAction,
  onSetValidUntil,
}: {
  article: GuideArticle;
  lang: Lang;
  sources: Record<string, GuideSource>;
  catMap: Map<string, GuideCategory>;
  busy: boolean;
  onAction: (slug: string, action: string, revision: number) => Promise<void>;
  onSetValidUntil: (slug: string, revision: number, validUntil: string | null) => Promise<void>;
}): JSX.Element {
  const [validInput, setValidInput] = useState(a.validUntil?.substring(0, 10) ?? "");
  const cat = catMap.get(a.category);
  const badge = STATUS_BADGE[a.status] ?? STATUS_BADGE.draft;
  const t = (bi: { en: string; pt: string }) => (lang === "pt" ? bi.pt : bi.en);

  return (
    <div style={{ padding: 16, borderRadius: 10, border: "1px solid var(--border)", background: "var(--glass)", maxHeight: "80vh", overflowY: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{t(a.title)}</h3>
        <span style={{ fontSize: 12, fontWeight: 700, color: badge.color }}>{badge.label}</span>
      </div>

      {/* Meta */}
      <div style={{ fontSize: 12, color: "var(--ink-sub)", marginBottom: 12 }}>
        <div>Slug: <code>{a.slug}</code> · Revision: {a.revision} · Kind: {a.summaryKind}</div>
        <div>Category: {cat ? `${cat.name.en} / ${cat.name.pt}` : a.category}</div>
        <div>Action: {a.action} · Keywords: {a.keywords ?? "—"}</div>
        {a.related && <div>Related: {a.related}</div>}
        {a.next && <div>Next: {a.next}</div>}
        <div>Valid until: {a.validUntil ?? "∞ (no expiration)"}</div>
        <div>Sources: {a.sourceIds.length > 0 ? a.sourceIds.map((id) => {
          const src = sources[id];
          return src ? <a key={id} href={src.url} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>[{id}]</a> : <span key={id}>[{id}?]</span>;
        }) : "none"}</div>
      </div>

      {/* Summary */}
      <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.1)", marginBottom: 10, fontSize: 13 }}>
        <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Summary ({lang.toUpperCase()})</div>
        {t(a.summary)}
      </div>

      {/* Callout */}
      {a.callout && (
        <div style={{ padding: 10, borderRadius: 6, border: "1px solid var(--accent)", marginBottom: 10, fontSize: 13 }}>
          <div style={{ fontWeight: 600, fontSize: 11, color: "var(--accent)", marginBottom: 4 }}>Callout ({a.callout.kind})</div>
          <div style={{ fontWeight: 600 }}>{t(a.callout.title)}</div>
          <div>{t(a.callout.text)}</div>
        </div>
      )}

      {/* Blocks (fragments) */}
      {a.blocks.map((b, i) => (
        <div key={i} style={{ padding: 8, borderRadius: 6, background: "rgba(0,0,0,0.05)", marginBottom: 6, fontSize: 13 }}>
          {b.heading && <div style={{ fontWeight: 600, marginBottom: 2 }}>{t(b.heading)}</div>}
          <div style={{ whiteSpace: "pre-wrap" }}>{t(b.text)}</div>
        </div>
      ))}

      {/* Page content */}
      {a.pageContent && (
        <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.08)", marginBottom: 10, fontSize: 13 }}>
          <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Page content ({lang.toUpperCase()})</div>
          <div style={{ whiteSpace: "pre-wrap" }}>{t(a.pageContent)}</div>
        </div>
      )}

      {/* Valid until editor */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, marginTop: 12, fontSize: 13 }}>
        <label>Valid until:</label>
        <input
          type="date"
          value={validInput}
          onChange={(e) => setValidInput(e.target.value)}
          style={{ padding: 4, borderRadius: 4, border: "1px solid var(--border)" }}
        />
        <button
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => void onSetValidUntil(a.slug, a.revision, validInput ? `${validInput}T23:59:59Z` : null)}
        >
          Save
        </button>
        <button
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={() => { setValidInput(""); void onSetValidUntil(a.slug, a.revision, null); }}
        >
          Clear (∞)
        </button>
      </div>

      {/* Status actions */}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {a.status !== "approved" && (
          <button className="btn btn-sm" style={{ background: "#2a8", color: "#fff" }} disabled={busy} onClick={() => void onAction(a.slug, "approve", a.revision)}>
            ✓ Approve
          </button>
        )}
        {a.status === "approved" && (
          <button className="btn btn-sm" style={{ background: "#c33", color: "#fff" }} disabled={busy} onClick={() => void onAction(a.slug, "retire", a.revision)}>
            ✗ Retire
          </button>
        )}
        {a.status !== "draft" && (
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void onAction(a.slug, "restore", a.revision)}>
            ↺ Restore to draft
          </button>
        )}
      </div>
    </div>
  );
}
