/**
 * Admin guide editorial review screen.
 *
 * Shows all articles (including drafts) for a guide edition, with:
 * - Category grouping and counts
 * - Per-article status badge (draft/review/approved)
 * - Bilingual content preview (EN/PT/Both side-by-side)
 * - Search + status/kind/validity filters
 * - Detail panel: full content with fragment metadata, sources, validity
 * - CAS conflict warning for rev2+ articles
 * - Status actions: approve / retire / restore with confirmation dialog
 * - Valid_until editor
 * - PREVIEW badge — clearly marks all content as unpublished drafts
 * - Resilient error handling — edition selector never hidden by errors
 *
 * Data fetched from GET /admin/guides/:editionSlug (includeAll=true, no-store).
 * No auto-approval — every status change is explicit, confirmed, and CAS-guarded.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { adminGet, adminSend } from "./adminApi";
import { AdminHeader, AdminLoading } from "./AdminUi";
import { AdminGuideTemplateEditor } from "./AdminGuideTemplateEditor";
import { GuideDraftBatchEditor } from "./GuideDraftBatchEditor";
import { AdminGuideEvidenceEditor } from "./AdminGuideEvidenceEditor";
import { TEMPLATE_TYPES, TEMPLATE_REGISTRY, type TemplateType } from "../domain/guideTemplates";
import { defaultPayload } from "./TemplateFieldEditors";

// --- Types matching the server PublicGuideCatalog shape (with drafts included) ---

interface GuideSource {
  url: string;
}

interface GuideBlock {
  heading?: { en: string; pt: string };
  text: { en: string; pt: string };
  // Admin-only fragment metadata (from includeAll)
  id?: string;
  sortOrder?: number;
  kind?: string;
  status?: string;
  sourceIds?: string[];
  validUntil?: string | null;
  verifiedAt?: string | null;
}

interface GuideArticle {
  slug: string;
  category: string;
  title: { en: string; pt: string };
  summary: { en: string; pt: string };
  summaryKind: string;
  status: string;
  keywords: string | null;
  aliases?: string[];
  action: string;
  blocks: GuideBlock[];
  callout?: { kind: string; title: { en: string; pt: string }; text: { en: string; pt: string } };
  pageContent?: { en: string[]; pt: string[] };
  sourceIds: string[];
  related: string | null;
  next: string | null;
  revision: number;
  validUntil: string | null;
  templateType?: string | null;
  templatePayload?: string | null;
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

type Lang = "en" | "pt" | "both";

const STATUS_BADGE: Record<string, { label: string; color: string }> = {
  draft: { label: "DRAFT", color: "#888" },
  review: { label: "REVIEW", color: "#c8a020" },
  approved: { label: "APPROVED", color: "#2a8" },
};

const KIND_EMOJI: Record<string, string> = {
  official: "🏛", julio: "👤", community: "👥", historical: "📜", practical: "🔧",
};

/** CAS test fixture slugs — excluded from canonical article counts and default view. */
const CAS_FIXTURE_PREFIXES = ["cas-"];
function isCasFixture(slug: string): boolean {
  return CAS_FIXTURE_PREFIXES.some((p) => slug.startsWith(p));
}

interface EditionOption { slug: string; revision: number; updatedAtUtc: string }
interface ConfirmAction { slug: string; action: string; revision: number; label: string }

export function AdminGuideScreen(): JSX.Element {
  const [searchParams] = useSearchParams();
  const editionParam = searchParams.get("edition");
  const [editions, setEditions] = useState<EditionOption[]>([]);
  const [edition, setEdition] = useState<string>(editionParam ?? "");
  const [catalog, setCatalog] = useState<GuideCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [showCas, setShowCas] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<string | null>(null);
  const [filterValidity, setFilterValidity] = useState<"all" | "expired" | "permanent" | "seasonal">("all");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDraftBatch, setShowDraftBatch] = useState(false);

  // Load available editions on mount
  useEffect(() => {
    adminGet<{ editions: { slug: string; revision: number; updatedAtUtc: string }[] }>("/guide-editions")
      .then((data) => {
        setEditions(data.editions);
        if (data.editions.length > 0 && !edition) {
          const match = editionParam
            ? data.editions.find((e) => e.slug === editionParam)
            : null;
          setEdition(match ? match.slug : data.editions[0].slug);
        }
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
      return data;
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

  const canonicalArticles = useMemo(() =>
    (catalog?.articles ?? []).filter((a) => !isCasFixture(a.slug)),
  [catalog]);

  const casArticles = useMemo(() =>
    (catalog?.articles ?? []).filter((a) => isCasFixture(a.slug)),
  [catalog]);

  const displayArticles = showCas ? (catalog?.articles ?? []) : canonicalArticles;

  const filtered = useMemo(() => {
    let list = displayArticles;

    if (filterStatus) list = list.filter((a) => a.status === filterStatus);
    if (filterKind) list = list.filter((a) => a.summaryKind === filterKind);

    const now = new Date().toISOString();
    if (filterValidity === "expired") list = list.filter((a) => a.validUntil && a.validUntil < now);
    if (filterValidity === "permanent") list = list.filter((a) => !a.validUntil);
    if (filterValidity === "seasonal") list = list.filter((a) => a.validUntil && a.validUntil >= now);

    const q = search.toLowerCase().trim();
    if (q) {
      list = list.filter((a) =>
        a.title.en.toLowerCase().includes(q) ||
        a.title.pt.toLowerCase().includes(q) ||
        a.slug.includes(q) ||
        (a.keywords ?? "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [displayArticles, search, filterStatus, filterKind, filterValidity]);

  const statusCounts = useMemo(() => {
    const c = { draft: 0, review: 0, approved: 0, total: 0 };
    for (const a of canonicalArticles) {
      c.total++;
      if (a.status in c) (c as Record<string, number>)[a.status]++;
    }
    return c;
  }, [canonicalArticles]);

  const kindCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of canonicalArticles) {
      const k = a.summaryKind || "unknown";
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [canonicalArticles]);

  const selected = useMemo(() => {
    if (!selectedSlug || !catalog) return null;
    return catalog.articles.find((a) => a.slug === selectedSlug) ?? null;
  }, [selectedSlug, catalog]);

  const requestAction = (slug: string, action: string, revision: number, label: string): void => {
    setConfirmAction({ slug, action, revision, label });
  };

  const executeAction = async (): Promise<void> => {
    if (!confirmAction) return;
    const { slug, action, revision } = confirmAction;
    setBusy(true);
    setActionMsg(null);
    setConfirmAction(null);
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

  const handleArticleCreated = useCallback((slug: string) => {
    setShowCreateDialog(false);
    void loadCatalog().then(() => setSelectedSlug(slug));
  }, [loadCatalog]);

  // Resilient rendering: edition selector always visible, error/loading shown inline
  const hasArticles = canonicalArticles.length > 0;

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
            {hasArticles && (
              <button className="btn btn-ghost btn-sm" onClick={() => {
                const cycle: Lang[] = ["en", "pt", "both"];
                setLang(cycle[(cycle.indexOf(lang) + 1) % cycle.length]);
              }}>
                {lang === "en" ? "🇬🇧 EN" : lang === "pt" ? "🇧🇷 PT" : "🇬🇧/🇧🇷 Both"}
              </button>
            )}
            {edition && (
              <button
                className="btn btn-sm"
                style={{ background: "#2a8", color: "#fff", fontWeight: 600 }}
                onClick={() => setShowCreateDialog(true)}
              >
                + New article
              </button>
            )}
            {catalog?.edition===edition&&<button className="btn btn-ghost btn-sm" disabled={busy||loading} onClick={()=>setShowDraftBatch(true)}>Import reviewed drafts</button>}
            <button className="btn btn-ghost btn-sm" onClick={() => void loadCatalog()}>↻ Refresh</button>
          </div>
        }
      />

      {/* Edition selector — ALWAYS visible */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>Edition:</label>
        {editions.length > 0 ? (
          <select
            value={edition}
            onChange={(e) => { setEdition(e.target.value); setSelectedSlug(null); setError(null); setConfirmAction(null); }}
            style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)", fontSize: 13 }}
          >
            {editions.map((ed) => (
              <option key={ed.slug} value={ed.slug}>
                {ed.slug} (rev {ed.revision}){ed.revision === 0 ? " — no guide" : ""}
              </option>
            ))}
          </select>
        ) : (
          <span style={{ fontSize: 13, color: "var(--ink-sub)" }}>
            {loading ? "Loading editions…" : "No editions found"}
          </span>
        )}
        {hasArticles && (
          <label style={{ fontSize: 12, cursor: "pointer", color: "var(--ink-sub)" }}>
            <input type="checkbox" checked={showCas} onChange={(e) => setShowCas(e.target.checked)} style={{ marginRight: 4 }} />
            Show CAS fixtures ({casArticles.length})
          </label>
        )}
      </div>

      {/* Inline states: loading / error / empty edition */}
      {loading && <AdminLoading />}
      {!loading && error && (
        <div style={{ padding: 16, borderRadius: 8, background: "rgba(200,50,50,0.1)", border: "1px solid #c33", marginBottom: 12 }}>
          <div style={{ fontWeight: 600, color: "#c33", marginBottom: 4 }}>Error loading guide</div>
          <div style={{ fontSize: 13, color: "var(--ink-sub)" }}>{error}</div>
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => void loadCatalog()}>Retry</button>
        </div>
      )}
      {!loading && !error && catalog && !hasArticles && (
        <div style={{ padding: 24, borderRadius: 8, background: "rgba(0,0,0,0.05)", textAlign: "center", marginBottom: 12 }}>
          <div style={{ fontSize: 48, marginBottom: 8 }}>📭</div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>No articles for "{edition}"</div>
          <div style={{ fontSize: 13, color: "var(--ink-sub)", marginTop: 4 }}>
            This edition has no guide content yet. Import articles or switch to another edition.
          </div>
        </div>
      )}

      {/* Evidence can be added even to an existing guide edition without articles. */}
      {catalog && !loading && !error && catalog.edition === edition && (
        <AdminGuideEvidenceEditor key={edition} editionSlug={edition} sources={catalog.sources}
          onReadback={readback => setCatalog(previous => previous?.edition === readback.edition ?
            {...previous, revision:readback.revision, sources:readback.sources} : previous)} />
      )}

      {/* Everything below only renders when we have articles */}
      {hasArticles && (
        <>
          {/* Stats bar */}
          <div style={{ display: "flex", gap: 16, padding: "8px 0", fontSize: 13, color: "var(--ink-sub)", flexWrap: "wrap" }}>
            <span>Canonical: <b>{statusCounts.total}</b></span>
            <span style={{ color: "#888" }}>Draft: <b>{statusCounts.draft}</b></span>
            <span style={{ color: "#c8a020" }}>Review: <b>{statusCounts.review}</b></span>
            <span style={{ color: "#2a8" }}>Approved: <b>{statusCounts.approved}</b></span>
            <span>Categories: <b>{catalog!.categories.length}</b></span>
            <span>Sources: <b>{Object.keys(catalog!.sources).length}</b></span>
            {casArticles.length > 0 && <span style={{ color: "#666" }}>CAS fixtures: {casArticles.length}</span>}
          </div>

          {/* Filter chips */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            <span style={{ fontSize: 11, color: "var(--ink-sub)", alignSelf: "center" }}>Status:</span>
            {(["draft", "review", "approved"] as const).map((s) => (
              <button key={s} onClick={() => setFilterStatus(filterStatus === s ? null : s)} style={{
                padding: "2px 10px", borderRadius: 12, fontSize: 11, fontWeight: 600, cursor: "pointer",
                border: filterStatus === s ? "2px solid var(--accent)" : "1px solid var(--border)",
                background: filterStatus === s ? "var(--accent)" : "transparent",
                color: filterStatus === s ? "#000" : (STATUS_BADGE[s]?.color ?? "var(--ink)"),
              }}>
                {s.toUpperCase()} ({statusCounts[s as keyof typeof statusCounts]})
              </button>
            ))}
            <span style={{ marginLeft: 8, fontSize: 11, color: "var(--ink-sub)", alignSelf: "center" }}>Kind:</span>
            {Object.entries(kindCounts).map(([k, n]) => (
              <button key={k} onClick={() => setFilterKind(filterKind === k ? null : k)} style={{
                padding: "2px 10px", borderRadius: 12, fontSize: 11, cursor: "pointer",
                border: filterKind === k ? "2px solid var(--accent)" : "1px solid var(--border)",
                background: filterKind === k ? "var(--accent)" : "transparent",
                color: filterKind === k ? "#000" : "var(--ink-sub)",
              }}>
                {KIND_EMOJI[k] ?? "?"} {k} ({n})
              </button>
            ))}
            <span style={{ marginLeft: 8, fontSize: 11, color: "var(--ink-sub)", alignSelf: "center" }}>Validity:</span>
            {(["all", "expired", "permanent", "seasonal"] as const).map((v) => (
              <button key={v} onClick={() => setFilterValidity(v)} style={{
                padding: "2px 10px", borderRadius: 12, fontSize: 11, cursor: "pointer",
                border: filterValidity === v ? "2px solid var(--accent)" : "1px solid var(--border)",
                background: filterValidity === v ? "var(--accent)" : "transparent",
                color: filterValidity === v ? "#000" : "var(--ink-sub)",
              }}>
                {v}
              </button>
            ))}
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

          {/* Confirmation dialog */}
          {confirmAction && (
            <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ background: "var(--bg, #1a1a1a)", border: "1px solid var(--border)", borderRadius: 12, padding: 24, maxWidth: 420, width: "90%" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Confirm: {confirmAction.label}</h3>
                <div style={{ fontSize: 13, marginBottom: 16, color: "var(--ink-sub)" }}>
                  <div>Article: <code>{confirmAction.slug}</code></div>
                  <div>Action: <b>{confirmAction.action}</b></div>
                  <div>Using revision: {confirmAction.revision} (CAS-guarded)</div>
                  <div style={{ marginTop: 8 }}>This action cannot be undone automatically. The article's revision will increment.</div>
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => setConfirmAction(null)}>Cancel</button>
                  <button className="btn btn-sm" style={{ background: confirmAction.action === "retire" ? "#c33" : "#2a8", color: "#fff" }} onClick={() => void executeAction()}>
                    Confirm {confirmAction.action}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showDraftBatch&&catalog?.edition===edition&&<GuideDraftBatchEditor edition={edition} catalog={catalog} onClose={()=>{setShowDraftBatch(false);void loadCatalog();}}/>}
          {showCreateDialog && (
            <CreateArticleDialog
              editionSlug={edition}
              categories={catalog?.categories ?? []}
              onCreated={handleArticleCreated}
              onClose={() => setShowCreateDialog(false)}
            />
          )}

          {filtered.length > 0 && filtered.length < canonicalArticles.length && (
            <div style={{ fontSize: 11, color: "var(--ink-sub)", marginBottom: 6 }}>Showing {filtered.length} of {canonicalArticles.length}</div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 1fr" : "1fr", gap: 16 }}>
            {/* Article list */}
            <div>
              {filtered.length === 0 && <p style={{ color: "var(--ink-sub)" }}>No articles match current filters</p>}
              {filtered.map((a) => {
                const cat = catMap.get(a.category);
                const badge = STATUS_BADGE[a.status] ?? STATUS_BADGE.draft;
                const isSelected = a.slug === selectedSlug;
                return (
                  <div
                    key={a.slug}
                    data-testid={`guide-admin-row-${a.slug}`}
                    onClick={() => { setSelectedSlug(isSelected ? null : a.slug); setConfirmAction(null); }}
                    style={{
                      padding: "10px 14px", marginBottom: 6, borderRadius: 8,
                      border: isSelected ? "2px solid var(--accent)" : "1px solid var(--border)",
                      background: isSelected ? "var(--glass-active, rgba(255,255,255,0.08))" : "var(--glass)",
                      cursor: "pointer", fontSize: 13,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 600 }}>
                        {lang === "both"
                          ? `${a.title.en} / ${a.title.pt}`
                          : lang === "pt" ? a.title.pt : a.title.en}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: badge.color, textTransform: "uppercase" }}>{badge.label}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--ink-sub)", marginTop: 2 }}>
                      {cat
                        ? (lang === "both"
                            ? `${cat.name.en} / ${cat.name.pt}`
                            : lang === "pt" ? cat.name.pt : cat.name.en)
                        : a.category} · {a.slug} · rev {a.revision} · {a.blocks.length} blocks
                      {a.validUntil && <> · expires {a.validUntil.substring(0, 10)}</>}
                      {a.revision > 1 && (
                        <span style={{ marginLeft: 4, padding: "1px 6px", borderRadius: 4, background: "#c8a020", color: "#000", fontSize: 10, fontWeight: 700 }}>
                          REV {a.revision}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Detail panel */}
            {selected && (
              <ArticleDetail
                key={edition+":"+selected.slug+":"+selected.revision}
                article={selected}
                lang={lang}
                sources={catalog!.sources}
                articleOptions={canonicalArticles.filter(a=>a.status==="approved").map(a=>({slug:a.slug,title:a.title.en}))}
                catMap={catMap}
                busy={busy}
                editionSlug={edition}
                onAction={requestAction}
                onSetValidUntil={doSetValidUntil}
                onReload={loadCatalog}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ArticleDetail({
  article: a,
  lang,
  sources,
  articleOptions,
  catMap,
  busy,
  editionSlug,
  onAction,
  onSetValidUntil,
  onReload,
}: {
  article: GuideArticle;
  lang: Lang;
  sources: Record<string, GuideSource>;
  articleOptions: {slug:string;title:string}[];
  catMap: Map<string, GuideCategory>;
  busy: boolean;
  editionSlug: string;
  onAction: (slug: string, action: string, revision: number, label: string) => void;
  onSetValidUntil: (slug: string, revision: number, validUntil: string | null) => Promise<void>;
  onReload: () => Promise<GuideCatalog | undefined> | void;
}): JSX.Element {
  const [validInput, setValidInput] = useState(a.validUntil?.substring(0, 10) ?? "");
  const cat = catMap.get(a.category);
  const badge = STATUS_BADGE[a.status] ?? STATUS_BADGE.draft;
  const t = <T,>(bi: { en: T; pt: T }) => (lang === "pt" ? bi.pt : lang === "en" ? bi.en : bi.en);
  const isBoth = lang === "both";

  return (
    <div style={{ padding: 16, borderRadius: 10, border: "1px solid var(--border)", background: "var(--glass)", maxHeight: "80vh", overflowY: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{isBoth ? `${a.title.en} / ${a.title.pt}` : t(a.title)}</h3>
        <span style={{ fontSize: 12, fontWeight: 700, color: badge.color }}>{badge.label}</span>
      </div>

      {/* Meta */}
      <div style={{ fontSize: 12, color: "var(--ink-sub)", marginBottom: 12 }}>
        <div>Slug: <code>{a.slug}</code> · Revision: {a.revision} · Kind: {KIND_EMOJI[a.summaryKind] ?? "?"} {a.summaryKind}</div>
        {/* CAS warning for rev2+ articles */}
        {a.revision > 1 && (
          <div style={{ padding: "6px 10px", marginTop: 6, marginBottom: 6, borderRadius: 6, background: "rgba(200,160,32,0.15)", border: "1px solid #c8a020", fontSize: 12 }}>
            <span style={{ fontWeight: 700, color: "#c8a020" }}>⚠ CAS Protection</span> — edited {a.revision - 1} time{a.revision > 2 ? "s" : ""}.
            Any update uses <code>expectedRevision={a.revision}</code>.
          </div>
        )}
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
      {isBoth ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
          <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.1)", fontSize: 13 }}>
            <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Summary (EN)</div>
            {a.summary.en}
          </div>
          <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.1)", fontSize: 13 }}>
            <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Summary (PT)</div>
            {a.summary.pt}
          </div>
        </div>
      ) : (
        <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.1)", marginBottom: 10, fontSize: 13 }}>
          <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Summary ({lang.toUpperCase()})</div>
          {t(a.summary)}
        </div>
      )}

      {/* Callout */}
      {a.callout && (
        isBoth ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <div style={{ padding: 10, borderRadius: 6, border: "1px solid var(--accent)", fontSize: 13 }}>
              <div style={{ fontWeight: 600, fontSize: 11, color: "var(--accent)", marginBottom: 4 }}>Callout EN ({a.callout.kind})</div>
              <div style={{ fontWeight: 600 }}>{a.callout.title.en}</div>
              <div>{a.callout.text.en}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 6, border: "1px solid var(--accent)", fontSize: 13 }}>
              <div style={{ fontWeight: 600, fontSize: 11, color: "var(--accent)", marginBottom: 4 }}>Callout PT ({a.callout.kind})</div>
              <div style={{ fontWeight: 600 }}>{a.callout.title.pt}</div>
              <div>{a.callout.text.pt}</div>
            </div>
          </div>
        ) : (
          <div style={{ padding: 10, borderRadius: 6, border: "1px solid var(--accent)", marginBottom: 10, fontSize: 13 }}>
            <div style={{ fontWeight: 600, fontSize: 11, color: "var(--accent)", marginBottom: 4 }}>Callout ({a.callout.kind})</div>
            <div style={{ fontWeight: 600 }}>{t(a.callout.title)}</div>
            <div>{t(a.callout.text)}</div>
          </div>
        )
      )}

      {/* Fragments with metadata */}
      {a.blocks.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>
            Fragments ({a.blocks.length})
          </div>
          {a.blocks.map((b, i) => {
            const isExpired = b.validUntil ? new Date(b.validUntil) < new Date() : false;
            return (
              <div key={i} style={{
                padding: 8, borderRadius: 6, background: "rgba(0,0,0,0.05)", marginBottom: 6, fontSize: 13,
                borderLeft: isExpired ? "3px solid #c33" : b.validUntil === null ? "3px solid #666" : "3px solid var(--border)",
              }}>
                {/* Fragment header with metadata */}
                {b.kind && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--ink-sub)", marginBottom: 4 }}>
                    <span>
                      #{i} {KIND_EMOJI[b.kind] ?? "?"} {b.kind} · {b.status ?? "—"}
                      {b.sourceIds && b.sourceIds.length > 0 && <> · sources: {b.sourceIds.map((sid) => {
                        const src = sources[sid];
                        return src ? <a key={sid} href={src.url} target="_blank" rel="noreferrer" style={{ marginLeft: 4 }}>[{sid}]</a> : <span key={sid} style={{ marginLeft: 4 }}>[{sid}?]</span>;
                      })}</>}
                    </span>
                    <span>
                      {b.validUntil ? (isExpired ? `⚠ expired ${b.validUntil.substring(0, 10)}` : `expires ${b.validUntil.substring(0, 10)}`) : "∞"}
                      {b.verifiedAt && <> · verified {b.verifiedAt.substring(0, 10)}</>}
                    </span>
                  </div>
                )}
                {isBoth ? (
                  <>
                    {b.heading && <div style={{ fontWeight: 600, marginBottom: 2 }}>{b.heading.en} / {b.heading.pt}</div>}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <div style={{ whiteSpace: "pre-wrap", fontSize: 12 }}><span style={{ fontSize: 10, color: "var(--ink-sub)" }}>EN</span><br/>{b.text.en}</div>
                      <div style={{ whiteSpace: "pre-wrap", fontSize: 12 }}><span style={{ fontSize: 10, color: "var(--ink-sub)" }}>PT</span><br/>{b.text.pt}</div>
                    </div>
                  </>
                ) : (
                  <>
                    {b.heading && <div style={{ fontWeight: 600, marginBottom: 2 }}>{t(b.heading)}</div>}
                    <div style={{ whiteSpace: "pre-wrap" }}>{t(b.text)}</div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Page content */}
      {a.pageContent && (
        isBoth ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.08)", fontSize: 13 }}>
              <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Page content (EN)</div>
              <div style={{ whiteSpace: "pre-wrap" }}>{a.pageContent.en.join("\n")}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.08)", fontSize: 13 }}>
              <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Page content (PT)</div>
              <div style={{ whiteSpace: "pre-wrap" }}>{a.pageContent.pt.join("\n")}</div>
            </div>
          </div>
        ) : (
          <div style={{ padding: 10, borderRadius: 6, background: "rgba(0,0,0,0.08)", marginBottom: 10, fontSize: 13 }}>
            <div style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", color: "var(--ink-sub)", marginBottom: 4 }}>Page content ({lang.toUpperCase()})</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{t(a.pageContent).join("\n")}</div>
          </div>
        )
      )}

      <EditorialContentEditor article={a} editionSlug={editionSlug} sources={sources} articleOptions={articleOptions} busy={busy} onReload={onReload} />

      {/* Template editor */}
      <AdminGuideTemplateEditor
        editionSlug={editionSlug}
        articleSlug={a.slug}
        revision={a.revision}
        currentType={a.templateType ?? null}
        currentPayload={a.templatePayload ?? null}
        onSaved={onReload}
      />

      {/* Valid until editor */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, marginTop: 12, fontSize: 13 }}>
        <label>Valid until:</label>
        <input
          type="date"
          value={validInput}
          onChange={(e) => setValidInput(e.target.value)}
          style={{ padding: 4, borderRadius: 4, border: "1px solid var(--border)" }}
        />
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void onSetValidUntil(a.slug, a.revision, validInput ? `${validInput}T23:59:59Z` : null)}>Save</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setValidInput(""); void onSetValidUntil(a.slug, a.revision, null); }}>Clear (∞)</button>
      </div>

      {/* Status actions — with confirmation */}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        {a.status !== "approved" && (
          <button className="btn btn-sm" style={{ background: "#2a8", color: "#fff" }} disabled={busy}
            title={`Approve with expectedRevision=${a.revision}`}
            onClick={() => onAction(a.slug, "approve", a.revision, "Approve article")}>
            ✓ Approve
          </button>
        )}
        {a.status === "approved" && (
          <button className="btn btn-sm" style={{ background: "#c33", color: "#fff" }} disabled={busy}
            onClick={() => onAction(a.slug, "retire", a.revision, "Retire article")}>
            ✗ Retire
          </button>
        )}
        {a.status !== "draft" && (
          <button className="btn btn-ghost btn-sm" disabled={busy}
            onClick={() => onAction(a.slug, "restore", a.revision, "Restore to draft")}>
            ↺ Restore to draft
          </button>
        )}
      </div>
    </div>
  );
}

/** Explicit CAS editor: never publishes on save, never retries with a new revision,
 * and uses the existing authenticated admin API without accessing the token.
 */
type EditableFragment = {headingEn:string;headingPt:string;textEn:string;textPt:string;kind:string;sourceIds:string[]};
const fragmentFields = ["headingEn","headingPt","textEn","textPt"] as const;
const fragmentInitial = (b: GuideBlock): EditableFragment => ({
  headingEn:b.heading?.en??"",headingPt:b.heading?.pt??"",textEn:b.text.en,textPt:b.text.pt,
  kind:b.kind??"practical",sourceIds:[...(b.sourceIds??[])],
});
const pair=(en:string,pt:string)=>!!en.trim()===!!pt.trim();
const fieldStyle={display:"block",width:"100%",minHeight:70,boxSizing:"border-box" as const,marginTop:4,marginBottom:8};
function EditorialSources({label,ids,sources,disabled,onChange}:{
  label:string;ids:string[];sources:Record<string,GuideSource>;disabled:boolean;onChange:(ids:string[])=>void;
}):JSX.Element {
  const missing=ids.filter(id=>!(id in sources));
  return <details><summary>{label} ({ids.length})</summary>
    <div style={{maxHeight:180,overflow:"auto"}}>
      {Object.entries(sources).map(([id,source])=><label key={id} style={{display:"block",fontSize:12,overflowWrap:"anywhere"}}>
        <input type="checkbox" aria-label={label+" "+id} checked={ids.includes(id)} disabled={disabled}
          onChange={e=>onChange(e.target.checked?[...ids,id]:ids.filter(x=>x!==id))}/>
        {id} · {source.url}
      </label>)}
      {missing.map(id=><label key={id} style={{display:"block",fontSize:12}}>
        <input type="checkbox" checked disabled={disabled} onChange={()=>onChange(ids.filter(x=>x!==id))}/>
        {id} (missing — remove or restore in source registry)
      </label>)}
    </div>
  </details>;
}
export function EditorialContentEditor({article:a,editionSlug,sources,articleOptions=[],busy,onReload}:{
  article:GuideArticle;editionSlug:string;sources:Record<string,GuideSource>;
  articleOptions?:{slug:string;title:string}[];busy:boolean;onReload:()=>Promise<GuideCatalog | undefined> | void;
}):JSX.Element {
  const [open,setOpen]=useState(false);
  const [saving,setSaving]=useState(false);
  const [locked,setLocked]=useState(false);
  const [notice,setNotice]=useState("");
  const inFlight=useRef(false);
  const initial={
    titleEn:a.title.en,titlePt:a.title.pt,
    summaryEn:a.summary.en, summaryPt:a.summary.pt,
    calloutKind:a.callout?.kind==="tip"?"":a.callout?.kind??"",
    calloutTitleEn:a.callout?.title.en??"", calloutTitlePt:a.callout?.title.pt??"",
    calloutTextEn:a.callout?.text.en??"", calloutTextPt:a.callout?.text.pt??"",
    pageContentEn:a.pageContent?.en.join("\n")??"", pageContentPt:a.pageContent?.pt.join("\n")??"",
    relatedSlug:a.related??"",nextSlug:a.next??"", keywords:a.keywords??"", aliasesText:(a.aliases??[]).join("\n"),
  };
  const [content,setContent]=useState(initial);
  const [articleSources,setArticleSources]=useState([...a.sourceIds]);
  const [fragment,setFragment]=useState<EditableFragment>({headingEn:"",headingPt:"",textEn:"",textPt:"",kind:"official",sourceIds:[]});
  const [editing,setEditing]=useState<{id:string;sortOrder:number;initial:EditableFragment;draft:EditableFragment}|null>(null);
  // Stable across ambiguous network failures; new revision remounts this editor.
  const [fragmentId]=useState(()=>"append_"+crypto.randomUUID());
  const path="/guides/"+encodeURIComponent(editionSlug)+"/articles/"+encodeURIComponent(a.slug);
  const disabled=busy||saving||locked;
  const validSources=(ids:string[])=>ids.every(id=>id in sources)&&new Set(ids).size===ids.length;
  const aliases=content.aliasesText.split("\n").map(x=>x.trim()).filter(Boolean);
  const validContent=content.keywords.length<=4000&&aliases.length<=50&&aliases.every(x=>x.length<=300)&&new Set(aliases).size===aliases.length&&!!content.titleEn.trim()&&!!content.titlePt.trim()&&!!content.summaryEn.trim()&&!!content.summaryPt.trim()&&
    pair(content.calloutTitleEn,content.calloutTitlePt)&&pair(content.calloutTextEn,content.calloutTextPt)&&
    (!content.calloutKind||(Object.prototype.hasOwnProperty.call(KIND_EMOJI,content.calloutKind)&&!!content.calloutTextEn.trim()&&!!content.calloutTextPt.trim()))&&
    (content.calloutKind!=="official"||articleSources.length>0)&&
    pair(content.pageContentEn,content.pageContentPt)&&validSources(articleSources)&&
    (a.summaryKind!=="official"||articleSources.length>0);
  const sourcesChanged=JSON.stringify(articleSources)!==JSON.stringify(a.sourceIds);
  const changed=Object.keys(initial).some(k=>initial[k as keyof typeof initial]!==content[k as keyof typeof content])||sourcesChanged;
  const validFragment=(f:EditableFragment)=>!!f.textEn.trim()&&!!f.textPt.trim()&&pair(f.headingEn,f.headingPt)&&
    validSources(f.sourceIds)&&(f.kind!=="official"||f.sourceIds.length>0);
  const readbackMatches=(fresh:GuideArticle,method:string,url:string,data:Record<string,unknown>)=>{
    if(fresh.revision!==a.revision+1)return false;
    const fieldsMatch=(observed:Record<string,unknown>)=>Object.entries(data).every(([k,value])=>
      !(k in observed)||observed[k]===value);
    if(url===path) {
      return fresh.status!=="approved"&&fieldsMatch({
        titleEn:fresh.title.en,titlePt:fresh.title.pt,summaryEn:fresh.summary.en,summaryPt:fresh.summary.pt,
        calloutKind:fresh.callout?.kind==="tip"?null:fresh.callout?.kind??null,
        calloutTitleEn:fresh.callout?.title.en??"",calloutTitlePt:fresh.callout?.title.pt??"",
        calloutTextEn:fresh.callout?.text.en??"",calloutTextPt:fresh.callout?.text.pt??"",
        pageContentEn:JSON.stringify(fresh.pageContent?.en??[]),pageContentPt:JSON.stringify(fresh.pageContent?.pt??[]),
        relatedSlug:fresh.related,nextSlug:fresh.next,sourceIdsJson:JSON.stringify(fresh.sourceIds),
        keywords:fresh.keywords??"",aliasesJson:JSON.stringify(fresh.aliases??[]),
      });
    }
    if(url.endsWith("/rollback"))return fresh.blocks.some(b=>url===path+"/fragments/"+b.id+"/rollback"&&b.status==="retired");
    const block=method==="POST"?fresh.blocks.find(b=>b.id===data.id):
      fresh.blocks.find(b=>url===path+"/fragments/"+b.sortOrder);
    if(!block)return false;
    const oldBlock=a.blocks.find(b=>b.sortOrder===block.sortOrder);
    if(method==="PUT"&&oldBlock?.id!==block.id)return false;
    if(!("status" in data)&&block.status==="approved")return false;
    return fieldsMatch({id:block.id,headingEn:block.heading?.en??(method==="POST"?null:""),
      headingPt:block.heading?.pt??(method==="POST"?null:""),textEn:block.text.en,textPt:block.text.pt,
      kind:block.kind,sourceIdsJson:JSON.stringify(block.sourceIds??[]),status:block.status});
  };
  const reloadAndDiscard=async()=>{
    setSaving(true);
    try {
      const catalog=await onReload();
      const fresh=catalog?.articles.find(item=>item.slug===a.slug);
      if(!fresh){setNotice("Reload failed. No further edits allowed until a fresh article is loaded.");return;}
      // A new revision remounts the parent. At the same revision, explicitly
      // discard uncommitted local state before allowing another attempt.
      if(fresh.revision===a.revision){
        setContent(initial);setArticleSources([...a.sourceIds]);setEditing(null);
        setFragment({headingEn:"",headingPt:"",textEn:"",textPt:"",kind:"official",sourceIds:[]});
        setLocked(false);setNotice("Reloaded current revision.");
      }
    } catch {setNotice("Reload failed. Reload again before further edits.");}
    finally{setSaving(false);}
  };
  const mutate=async(method:string,url:string,data:Record<string,unknown>,message:string)=>{
    if(inFlight.current||locked||busy)return;
    inFlight.current=true;setSaving(true);setNotice("");
    try {
      await adminSend(url,method,{...data,expectedRevision:a.revision});
      // Do not allow another mutation with the stale revision while reloading.
      setLocked(true);
      const catalog=await onReload();
      const readback=catalog?.articles.find(item=>item.slug===a.slug);
      setNotice(readback&&readbackMatches(readback,method,url,data)?message:
        "Write accepted; fresh revision not verified. Reload and inspect the saved content before continuing.");
    } catch(err:unknown) {
      // A failed transport may have committed, and a conflict is never retried automatically.
      setLocked(true);
      setNotice("Save not confirmed: "+(err instanceof Error?err.message:"request failed")+". Reload and review before retrying.");
    } finally {inFlight.current=false;setSaving(false);}
  };
  const saveContent=()=>{
    const patch:Record<string,unknown>={};
    for(const k of Object.keys(content) as (keyof typeof content)[]) {
      if(content[k]===initial[k]) continue;
      if(k==="calloutKind"){patch.calloutKind=content.calloutKind||null;continue;}
      if(k==="aliasesText"){patch.aliasesJson=JSON.stringify(aliases);continue;}
      patch[k]=k.startsWith("pageContent")?JSON.stringify(content[k].split("\n").map(x=>x.trim()).filter(Boolean)):
        k==="relatedSlug"||k==="nextSlug"?content[k]||null:content[k];
    }
    if(sourcesChanged)patch.sourceIdsJson=JSON.stringify(articleSources);
    // Existing API treats metadata-only patches as non-content. Include the unchanged
    // summary to explicitly stage source/link corrections for review as well.
    if(sourcesChanged||"relatedSlug" in patch||"nextSlug" in patch||"keywords" in patch||"aliasesJson" in patch||"calloutKind" in patch) patch.summaryEn=content.summaryEn;
    void mutate("PUT",path,patch,"Saved for review. Approve separately after checking both languages.");
  };
  const add=()=>void mutate("POST",path+"/fragments",{
    id:fragmentId,headingEn:fragment.headingEn.trim()||null,headingPt:fragment.headingPt.trim()||null,
    textEn:fragment.textEn,textPt:fragment.textPt,kind:fragment.kind,sourceIdsJson:JSON.stringify(fragment.sourceIds),
  },"Fragment saved for review; not public.");
  const saveExisting=()=>{
    if(!editing||!validFragment(editing.draft))return;
    const patch:Record<string,unknown>={};
    for(const k of [...fragmentFields,"kind"] as const) if(editing.draft[k]!==editing.initial[k]) patch[k]=editing.draft[k];
    if(JSON.stringify(editing.initial.sourceIds)!==JSON.stringify(editing.draft.sourceIds)) patch.sourceIdsJson=JSON.stringify(editing.draft.sourceIds);
    if(!Object.keys(patch).length)return;
    // Force review for provenance/kind edits too, without changing values or IDs.
    if("kind" in patch||"sourceIdsJson" in patch)patch.textEn=editing.draft.textEn;
    void mutate("PUT",path+"/fragments/"+editing.sortOrder,patch,"Existing fragment saved for review; approval is separate.");
  };
  const fields=(value:EditableFragment,onChange:(value:EditableFragment)=>void,label:string)=><>
    {fragmentFields.map(k=><label key={k} style={{display:"block",fontSize:12}}>{label+k.replace(/([A-Z])/g," $1")}
      <textarea style={fieldStyle} value={value[k]} disabled={disabled} onChange={e=>onChange({...value,[k]:e.target.value})}/>
    </label>)}
    <label>{label}Kind <select value={value.kind} disabled={disabled} onChange={e=>onChange({...value,kind:e.target.value})}>
      {Object.keys(KIND_EMOJI).map(k=><option key={k}>{k}</option>)}
    </select></label>
  </>;
  const linkOptions=articleOptions.filter(item=>item.slug!==a.slug);
  return <section aria-label="Editorial content editor" style={{marginTop:12,border:"1px solid var(--border)",borderRadius:8,padding:10}}>
    <button className="btn btn-ghost btn-sm" onClick={()=>setOpen(!open)} aria-expanded={open}>Edit article text / add fragment</button>
    {open&&<div>
      <p style={{fontSize:12}}>Save uses revision {a.revision}. Content changes require review; no automatic publication. Page content is one paragraph per line.</p>
      {(["titleEn","titlePt","summaryEn","summaryPt","calloutTitleEn","calloutTitlePt","calloutTextEn","calloutTextPt","pageContentEn","pageContentPt"] as const).map(k=>
        <label key={k} style={{display:"block",fontSize:12}}>{k.replace(/([A-Z])/g," $1")}
          <textarea style={fieldStyle} value={content[k]} disabled={disabled} onChange={e=>setContent({...content,[k]:e.target.value})}/>
        </label>)}
      <label style={{display:"block",fontSize:12}}>Callout kind
        <select value={content.calloutKind} disabled={disabled} onChange={e=>setContent({...content,calloutKind:e.target.value})}>
          <option value="">Unclassified (default tip if text is present)</option>
          {Object.keys(KIND_EMOJI).map(k=><option key={k} value={k}>{k}</option>)}
        </select>
      </label>
      <label style={{display:"block",fontSize:12}}>Keywords
        <textarea style={fieldStyle} value={content.keywords} disabled={disabled} onChange={e=>setContent({...content,keywords:e.target.value})}/>
      </label>
      <label style={{display:"block",fontSize:12}}>Aliases (one per line)
        <textarea style={fieldStyle} value={content.aliasesText} disabled={disabled} onChange={e=>setContent({...content,aliasesText:e.target.value})}/>
      </label>
      <EditorialSources label="Article sources" ids={articleSources} sources={sources} disabled={disabled} onChange={setArticleSources}/>
      {(["relatedSlug","nextSlug"] as const).map(k=><label key={k} style={{display:"block",fontSize:12}}>
        {k==="relatedSlug"?"Related article":"Next article"} <select value={content[k]} disabled={disabled}
          onChange={e=>setContent({...content,[k]:e.target.value})}>
          <option value="">None</option>
          {content[k]&&!linkOptions.some(x=>x.slug===content[k])&&<option value={content[k]}>{content[k]} (current)</option>}
          {linkOptions.map(x=><option key={x.slug} value={x.slug}>{x.title} ({x.slug})</option>)}
        </select>
      </label>)}
      <button className="btn btn-sm" disabled={disabled||!changed||!validContent} onClick={saveContent}>Save text for review</button>
      {!validContent&&<p role="alert">Provide both languages, non-empty titles and summaries, unique aliases, bilingual callout text when a kind is selected, and valid sources for official content.</p>}
      <hr/>
      <h4>Edit existing fragments</h4>
      {a.blocks.map(b=><div key={b.id??b.sortOrder} style={{marginTop:8}}>
        <div style={{fontSize:12,overflowWrap:"anywhere"}}>{b.heading?.en??b.text.en} / {b.heading?.pt??b.text.pt} · {b.status??"unknown"}</div>
        {b.id&&b.sortOrder!==undefined&&b.status!=="retired"&&<button className="btn btn-ghost btn-sm" disabled={disabled}
          onClick={()=>{const initial=fragmentInitial(b);setEditing({id:b.id!,sortOrder:b.sortOrder!,initial,draft:{...initial}});}}>
          Edit fragment #{b.sortOrder}
        </button>}
        {editing&&editing.id===b.id&&<div style={{padding:8,border:"1px solid var(--border)"}}>
          {fields(editing.draft,draft=>setEditing({...editing,draft}),"Existing ")}
          <EditorialSources label="Existing fragment sources" ids={editing.draft.sourceIds} sources={sources} disabled={disabled}
            onChange={sourceIds=>setEditing({...editing,draft:{...editing.draft,sourceIds}})}/>
          <button className="btn btn-sm" disabled={disabled||!validFragment(editing.draft)||JSON.stringify(editing.initial)===JSON.stringify(editing.draft)} onClick={saveExisting}>Save existing fragment for review</button>
          <button className="btn btn-ghost btn-sm" disabled={disabled} onClick={()=>setEditing(null)}>Cancel fragment edit</button>
        </div>}
      </div>)}
      <hr/>
      <h4>Add new fragment</h4>
      {fields(fragment,setFragment,"")}
      <EditorialSources label="New fragment sources" ids={fragment.sourceIds} sources={sources} disabled={disabled} onChange={sourceIds=>setFragment({...fragment,sourceIds})}/>
      <button className="btn btn-sm" disabled={disabled||!validFragment(fragment)} onClick={add}>Add fragment for review</button>
      {a.blocks.filter(b=>b.status==="review"||b.status==="draft").map(b=>
        <div key={b.id} style={{marginTop:8}}>
          <div style={{fontSize:12,overflowWrap:"anywhere"}}>{b.heading?.en??b.text.en} / {b.heading?.pt??b.text.pt}</div>
          {b.sortOrder!==undefined&&<button disabled={disabled} className="btn btn-ghost btn-sm"
            onClick={()=>{if(window.confirm("Approve only this fragment? Review both languages and sources first."))void mutate("PUT",path+"/fragments/"+b.sortOrder,{status:"approved"},"Fragment approved. Article approval remains separate.");}}>Approve this fragment</button>}
          {b.status==="review"&&b.id?.startsWith("append_")&&<button disabled={disabled} className="btn btn-ghost btn-sm"
            onClick={()=>{if(window.confirm("Roll back this unpublished fragment?"))void mutate("POST",path+"/fragments/"+b.id+"/rollback",{},"Fragment retired.");}}>Rollback unpublished fragment</button>}
        </div>)}
    </div>}
    {notice&&<p role="status">{notice}</p>}
    {locked&&<button className="btn btn-ghost btn-sm" disabled={saving||busy} onClick={()=>{void reloadAndDiscard();}}>Reload saved article</button>}
  </section>;
}

// ═══════════════════════════════════════════════════════════════════
// Create Article Dialog
// ═══════════════════════════════════════════════════════════════════

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 100);
}

interface CreateArticleDialogProps {
  editionSlug: string;
  categories: { id: string; name: { en: string; pt: string } }[];
  onCreated: (slug: string) => void;
  onClose: () => void;
}

function CreateArticleDialog({
  editionSlug,
  categories,
  onCreated,
  onClose,
}: CreateArticleDialogProps): JSX.Element {
  const [slug, setSlug] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [titlePt, setTitlePt] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [summaryEn, setSummaryEn] = useState("");
  const [summaryPt, setSummaryPt] = useState("");
  const [summaryKind, setSummaryKind] = useState("practical");
  const [templateType, setTemplateType] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoSlug, setAutoSlug] = useState(true);

  const handleTitleEnChange = useCallback((val: string) => {
    setTitleEn(val);
    if (autoSlug) setSlug(slugify(val));
  }, [autoSlug]);

  const slugValid = useMemo(() => {
    if (!slug) return false;
    return /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(slug);
  }, [slug]);

  const canSave = slugValid && titleEn.trim() && titlePt.trim() && categoryId && !saving;

  const handleCreate = useCallback(async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);

    const body: Record<string, unknown> = {
      slug,
      titleEn: titleEn.trim(),
      titlePt: titlePt.trim(),
      categoryId,
      summaryEn: summaryEn.trim(),
      summaryPt: summaryPt.trim(),
      summaryKind,
    };

    if (templateType) {
      body.templateType = templateType;
      const payload = defaultPayload(templateType as TemplateType, editionSlug, slug);
      body.templatePayload = JSON.stringify(payload);
    }

    try {
      await adminSend(`/guides/${editionSlug}/articles`, "POST", body);
      onCreated(slug);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Creation failed");
    } finally {
      setSaving(false);
    }
  }, [canSave, slug, titleEn, titlePt, categoryId, summaryEn, summaryPt, summaryKind, templateType, editionSlug, onCreated]);

  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1000,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        background: "var(--bg, #1a1a1a)", border: "1px solid var(--border)",
        borderRadius: 12, padding: 24, maxWidth: 560, width: "95%", maxHeight: "85vh", overflowY: "auto",
      }}>
        <h3 style={{ margin: "0 0 16px", fontSize: 16 }}>
          Create new article
          <span style={{ fontSize: 12, fontWeight: 400, color: "var(--ink-sub)", marginLeft: 8 }}>
            in {editionSlug}
          </span>
        </h3>

        {/* Slug */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>
            Slug
            <span style={{ fontWeight: 400, color: "var(--ink-sub)", marginLeft: 4 }}>
              (URL identifier — lowercase, hyphens only)
            </span>
          </label>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="text"
              value={slug}
              onChange={(e) => { setAutoSlug(false); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); }}
              placeholder="my-article-slug"
              style={{
                flex: 1, padding: "6px 8px", borderRadius: 6, fontSize: 13,
                border: `1px solid ${slug && !slugValid ? "#c33" : "var(--border)"}`,
                background: "var(--glass)", color: "var(--ink)",
              }}
            />
            <label style={{ fontSize: 11, cursor: "pointer", color: "var(--ink-sub)", whiteSpace: "nowrap" }}>
              <input
                type="checkbox"
                checked={autoSlug}
                onChange={(e) => setAutoSlug(e.target.checked)}
                style={{ marginRight: 3 }}
              />
              Auto
            </label>
          </div>
          {slug && !slugValid && (
            <div style={{ fontSize: 11, color: "#c33", marginTop: 2 }}>
              Must be 2-100 chars, start/end with letter or number
            </div>
          )}
        </div>

        {/* Title EN / PT */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>
              Title (EN) <span style={{ color: "#c33" }}>*</span>
            </label>
            <input
              type="text"
              value={titleEn}
              onChange={(e) => handleTitleEnChange(e.target.value)}
              placeholder="Article title in English"
              style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)" }}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>
              Title (PT) <span style={{ color: "#c33" }}>*</span>
            </label>
            <input
              type="text"
              value={titlePt}
              onChange={(e) => setTitlePt(e.target.value)}
              placeholder="Título do artigo em português"
              style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)" }}
            />
          </div>
        </div>

        {/* Category + Kind */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>
              Category <span style={{ color: "#c33" }}>*</span>
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)" }}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name.en} / {c.name.pt}</option>
              ))}
              {categories.length === 0 && <option value="">No categories available</option>}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>Kind</label>
            <select
              value={summaryKind}
              onChange={(e) => setSummaryKind(e.target.value)}
              style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)" }}
            >
              <option value="practical">🔧 Practical</option>
              <option value="official">🏛 Official</option>
              <option value="community">👥 Community</option>
              <option value="historical">📜 Historical</option>
              <option value="julio">👤 Julio</option>
            </select>
          </div>
        </div>

        {/* Summary EN / PT */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>Summary (EN)</label>
            <textarea
              value={summaryEn}
              onChange={(e) => setSummaryEn(e.target.value)}
              placeholder="Brief English summary (optional)"
              rows={3}
              style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)", resize: "vertical" }}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>Summary (PT)</label>
            <textarea
              value={summaryPt}
              onChange={(e) => setSummaryPt(e.target.value)}
              placeholder="Resumo breve em português (opcional)"
              rows={3}
              style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)", resize: "vertical" }}
            />
          </div>
        </div>

        {/* Template type */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 2 }}>
            Template type
            <span style={{ fontWeight: 400, color: "var(--ink-sub)", marginLeft: 4 }}>
              (optional — adds visual template with defaults)
            </span>
          </label>
          <select
            value={templateType}
            onChange={(e) => setTemplateType(e.target.value)}
            style={{ width: "100%", padding: "6px 8px", borderRadius: 6, fontSize: 13, border: "1px solid var(--border)", background: "var(--glass)", color: "var(--ink)" }}
          >
            <option value="">— None (text-only article) —</option>
            {TEMPLATE_TYPES.map((t) => {
              const reg = TEMPLATE_REGISTRY[t];
              return (
                <option key={t} value={t}>
                  {reg.icon} {reg.label.en} ({t})
                  {!reg.editorReady ? " [code-only]" : ""}
                </option>
              );
            })}
          </select>
        </div>

        {error && (
          <div style={{
            padding: "8px 12px", marginBottom: 12, borderRadius: 6, fontSize: 12,
            background: "rgba(204,51,51,0.15)", color: "#c33",
          }}>
            ✗ {error}
          </div>
        )}

        <div style={{
          padding: "8px 12px", marginBottom: 12, borderRadius: 6, fontSize: 11,
          background: "rgba(42,136,66,0.1)", color: "#2a8", border: "1px solid rgba(42,136,66,0.3)",
        }}>
          Created articles start as <b>draft</b> (not visible to users).
          No evidence or sources are auto-generated.
          Use the template editor and editorial review after creation.
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={saving}>Cancel</button>
          <button
            className="btn btn-sm"
            style={{ background: "#2a8", color: "#fff", fontWeight: 700 }}
            disabled={!canSave}
            onClick={() => void handleCreate()}
          >
            {saving ? "Creating…" : "Create article"}
          </button>
        </div>
      </div>
    </div>
  );
}
