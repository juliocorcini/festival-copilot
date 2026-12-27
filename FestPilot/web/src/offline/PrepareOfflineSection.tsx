/**
 * "Prepare offline" UI section — LEIA step 08.
 *
 * Shows: edition, language, revision, last sync, what's available, action to remove.
 * Preparation with progress. Only approved/published content.
 * No admin, drafts, tokens, position, or private data.
 *
 * Target: web/src/offline/PrepareOfflineSection.tsx
 * Integrated into: web/src/routes/settings/OfflineScreen.tsx (replaces the placeholder)
 */
import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { getActiveManifest, purgeExpiredManifests } from "./offlineStore";
import { useOfflinePrepare, type PrepareOptions } from "./useOfflinePrepare";
import type { OfflineManifest } from "./types";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(ts: number | null): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: "short",
    timeStyle: "short",
  });
}

const PHASE_LABELS: Record<string, { en: string; pt: string }> = {
  "fetching-lineup": { en: "Downloading lineup…", pt: "Baixando lineup…" },
  "fetching-guide": { en: "Downloading guide articles…", pt: "Baixando artigos do guia…" },
  "fetching-translations": { en: "Downloading translations…", pt: "Baixando traduções…" },
  "writing-idb": { en: "Saving to device…", pt: "Salvando no aparelho…" },
  "priming-sw": { en: "Preparing offline shell…", pt: "Preparando shell offline…" },
  "verifying": { en: "Verifying…", pt: "Verificando…" },
  "done": { en: "Saved for offline!", pt: "Salvo para offline!" },
  "error": { en: "Preparation failed", pt: "Falha na preparação" },
};

interface PrepareOfflineSectionProps {
  editionKey: string;
  festivalId: string | null;
  editionSlug: string;
  lang: "en" | "pt" | "both";
  apiUrl: string;
}

export function PrepareOfflineSection({
  editionKey,
  festivalId,
  editionSlug,
  lang,
  apiUrl,
}: PrepareOfflineSectionProps): JSX.Element {
  const t = useT();
  const [state, actions] = useOfflinePrepare();
  const [activeManifest, setActiveManifest] = useState<OfflineManifest | null>(null);
  const [loading, setLoading] = useState(true);

  // Load active manifest on mount + purge expired manifests (24h)
  useEffect(() => {
    getActiveManifest()
      .then((m) => {
        setActiveManifest(m);
        setLoading(false);
      })
      .catch(() => setLoading(false));
    purgeExpiredManifests().catch(() => {});
  }, [state.manifest]);

  const handlePrepare = async (): Promise<void> => {
    const opts: PrepareOptions = { editionKey, festivalId, editionSlug, lang, apiUrl };
    await actions.prepare(opts);
  };

  const handleRemove = async (): Promise<void> => {
    await actions.remove();
    setActiveManifest(null);
  };

  const isPreparing =
    state.phase !== "idle" && state.phase !== "done" && state.phase !== "error";

  const manifest = state.manifest ?? activeManifest;

  if (loading) {
    return (
      <section className="glass" style={{ padding: 16 }} data-testid="offline-prepare">
        <p className="row-sub">{t("offline.saving")}</p>
      </section>
    );
  }

  return (
    <section className="glass" style={{ padding: 16 }} data-testid="offline-prepare">
      <h3 style={{ marginTop: 0 }}>{t("offline.makeAvailable")}</h3>

      {/* Active manifest info */}
      {manifest && manifest.status === "active" && (
        <div data-testid="offline-manifest-info" style={{ marginBottom: 12 }}>
          <div className="row-sub" style={{ fontSize: "0.85rem" }}>
            <div><strong>Edition:</strong> {manifest.editionKey}</div>
            {manifest.editionKey !== editionKey && (
              <div
                className="row-sub"
                style={{ color: "var(--warn, #e8a020)", fontSize: "0.8rem", marginTop: 4 }}
                data-testid="offline-stale-edition"
              >
                ⚠ {t("offline.staleEdition")}
              </div>
            )}
            <div><strong>Language:</strong> {manifest.lang}</div>
            <div>
              <strong>Last saved:</strong>{" "}
              <span data-testid="offline-last-sync">{formatDate(manifest.activatedAt)}</span>
            </div>
            <div>
              <strong>Size:</strong>{" "}
              <span data-testid="offline-size">{formatBytes(manifest.byteEstimate)}</span>
            </div>
            {manifest.guideRevision != null && (
              <div><strong>Guide revision:</strong> {manifest.guideRevision}</div>
            )}
          </div>

          {/* Content flags */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            {manifest.contentFlags.lineup && (
              <span className="pill ok" data-testid="offline-flag-lineup">
                <span className="ms" style={{ fontSize: 14 }}>music_note</span> {t("offline.lineup")}
              </span>
            )}
            {manifest.contentFlags.guide && (
              <span className="pill ok" data-testid="offline-flag-guide">
                <span className="ms" style={{ fontSize: 14 }}>menu_book</span> Guide
              </span>
            )}
            {manifest.contentFlags.map && (
              <span className="pill ok" data-testid="offline-flag-map">
                <span className="ms" style={{ fontSize: 14 }}>map</span> {t("offline.venueMap")}
              </span>
            )}
            {manifest.contentFlags.translations && (
              <span className="pill ok" data-testid="offline-flag-translations">
                <span className="ms" style={{ fontSize: 14 }}>translate</span> Translations
              </span>
            )}
            {manifest.contentFlags.shell && (
              <span className="pill ok" data-testid="offline-flag-shell">
                <span className="ms" style={{ fontSize: 14 }}>phone_android</span> App shell
              </span>
            )}
          </div>
        </div>
      )}

      {/* Progress bar during preparation */}
      {isPreparing && (
        <div data-testid="offline-progress" style={{ marginBottom: 12 }}>
          <div
            style={{
              height: 6,
              borderRadius: 3,
              background: "var(--border)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${state.progress}%`,
                background: "var(--primary)",
                transition: "width 300ms ease",
              }}
              data-testid="offline-progress-bar"
              data-progress={state.progress}
            />
          </div>
          <p className="row-sub" style={{ marginTop: 4, fontSize: "0.8rem" }}>
            {PHASE_LABELS[state.phase]?.en ?? state.phase}
          </p>
        </div>
      )}

      {/* Error */}
      {state.phase === "error" && (
        <div
          className="row-sub"
          style={{ color: "var(--danger, #e53e3e)", marginBottom: 12 }}
          data-testid="offline-error"
        >
          {state.error === "guide_download_failed" || state.error === "guide_download_invalid"
            ? t("offline.guideDownloadFailed") : state.error}
        </div>
      )}

      {/* Success message */}
      {state.phase === "done" && (
        <div
          className="row-sub"
          style={{ color: "var(--ok-ink)", marginBottom: 12 }}
          data-testid="offline-success"
        >
          ✓ {t("offline.saved")}
        </div>
      )}

      {/* Guide data warning — guide fetch failed but prepare otherwise succeeded */}
      {state.phase === "done" && state.guideSkipped && (
        <div
          className="row-sub"
          style={{ color: "var(--warn, #e8a020)", marginBottom: 12 }}
          data-testid="offline-guide-warning"
        >
          ⚠ {t("offline.guideSkipped")}
        </div>
      )}

      {/* Stale warning */}
      {state.staleRevision && (
        <div
          className="row-sub"
          style={{ color: "var(--warn, #e8a020)", marginBottom: 12 }}
          data-testid="offline-stale"
        >
          A newer version is available. Tap "Refresh" to update.
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!manifest && !isPreparing && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handlePrepare()}
            data-testid="offline-prepare-btn"
          >
            <span className="ms">download</span> {t("offline.makeAvailable")}
          </button>
        )}

        {manifest && manifest.status === "active" && !isPreparing && (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void handlePrepare()}
              data-testid="offline-refresh-btn"
            >
              <span className="ms">refresh</span> {t("offline.refresh")}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void handleRemove()}
              data-testid="offline-remove-btn"
              style={{ color: "var(--danger, #e53e3e)" }}
            >
              <span className="ms">delete</span> Remove
            </button>
          </>
        )}
      </div>

      {/* Privacy note */}
      <p className="row-sub" style={{ fontSize: "0.75rem", marginTop: 12, opacity: 0.7 }}>
        {t("offline.blurb")}
        {" Only published content is saved. No personal data, favorites, or plans are included in the offline package."}
      </p>
    </section>
  );
}
