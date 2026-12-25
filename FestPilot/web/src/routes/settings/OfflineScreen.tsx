/**
 * B6.5 offline & data (G3.3 offline contract, DEC-022) + PWA install/update (R10.2). Surfaces
 * connectivity + what's actually cached for no-signal use (lineup, venue map, map art) and a one-tap
 * "Make available offline" that primes those caches via the service worker. Also hosts the real
 * install affordance (beforeinstallprompt / iOS instructions / installed state) and an honest
 * "Check for updates" backed by the SW update flow. Plan/favorites are local-first (DEC-041), already
 * offline, so they aren't listed here.
 */
import { useEffect, useState } from "react";
import { StackHeader } from "../../app/StackHeader";
import { useInstallPrompt } from "../../app/pwaInstall";
import { useUpdateCheck, type UpdateCheckState } from "../../app/useUpdateCheck";
import { useT, type TranslateFn } from "../../i18n";
import { PrepareOfflineSection } from "../../offline/PrepareOfflineSection";
import { useActiveEdition } from "../../data/companionStore";
import { resolvePersistedFestivalId } from "../../data/lineupCache";
import { API_BASE } from "../../data/api";
import { APP_VERSION } from "../../data/changelog";
export function OfflineScreen(): JSX.Element {
  const t = useT();
  const [online, setOnline] = useState<boolean>(typeof navigator === "undefined" ? true : navigator.onLine);
  const update = useUpdateCheck();

  const { activeEditionKey } = useActiveEdition();
  const festivalId = resolvePersistedFestivalId();

  // Guide API indexes by edition slug — the festival slug from the API response,
  // persisted in fp.festival.slug and used in /f/:slug/guide routes.
  // activeEditionKey from companionStore may be a different internal key.
  const editionSlug = (() => {
    try {
      const persisted = localStorage.getItem("fp.festival.slug");
      if (persisted) return persisted;
    } catch { /* storage unavailable */ }
    return activeEditionKey;
  })();

  useEffect(() => {
    const up = (): void => setOnline(true);
    const down = (): void => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return (
    <>
      <StackHeader title={t("settings.offline")} backTo="/settings" />
      <div className="screen">
        <section className="glass" style={{ overflow: "hidden" }}>
          <div className="row">
            <span className="ms" style={{ color: online ? "var(--ok-ink)" : "var(--muted)" }}>
              {online ? "wifi" : "wifi_off"}
            </span>
            <span className="row-main">
              <span className="row-title">{t("offline.connection")}</span>
              <span className="row-sub">{online ? t("offline.online") : t("offline.offline")}</span>
            </span>
            <span className={`pill ${online ? "ok" : ""}`}>{online ? t("offline.live") : t("offline.cached")}</span>
          </div>
          <InstallRow t={t} />
        </section>

        {editionSlug ? (
          <PrepareOfflineSection
            editionKey={activeEditionKey ?? editionSlug}
            festivalId={festivalId}
            editionSlug={editionSlug}
            lang="both"
            apiUrl={API_BASE}
          />
        ) : (
          <section className="glass" style={{ overflow: "hidden" }}>
            <p className="src" style={{ textAlign: "center", padding: "12px 16px" }}>
              {t("offline.dataUnavailable")}
            </p>
          </section>
        )}

        <UpdateControl
          t={t}
          check={update.state}
          onCheck={update.check}
          onApply={update.apply}
          onForce={update.force}
        />

        <p className="src" style={{ textAlign: "center" }}>{t("offline.blurb")}</p>
      </div>
    </>
  );
}

/** The install affordance — adapts to Chrome/Android (prompt), iOS (instructions), or installed. */
function InstallRow({ t }: { t: TranslateFn }): JSX.Element {
  const { state, promptInstall } = useInstallPrompt();

  if (state === "installable") {
    return (
      <button className="row" style={rowButton} onClick={() => void promptInstall()}>
        <span className="ms">install_mobile</span>
        <span className="row-main">
          <span className="row-title">{t("install.add")}</span>
          <span className="row-sub">{t("install.addSub")}</span>
        </span>
        <span className="ms" style={{ color: "var(--muted)" }}>chevron_right</span>
      </button>
    );
  }

  const sub =
    state === "installed" ? t("install.running") : state === "ios" ? t("install.iosSub") : t("install.unavailableSub");

  return (
    <div className="row">
      <span className="ms" style={{ color: state === "installed" ? "var(--ok-ink)" : undefined }}>install_mobile</span>
      <span className="row-main">
        <span className="row-title">{state === "ios" ? t("install.add") : t("install.title")}</span>
        <span className="row-sub">{sub}</span>
      </span>
      {state === "installed" && <span className="pill ok">{t("install.installed")}</span>}
    </div>
  );
}

/** Honest update check: reports a waiting update (with reload), latest-version, or unsupported. */
function UpdateControl({
  t,
  check,
  onCheck,
  onApply,
  onForce,
}: {
  t: TranslateFn;
  check: UpdateCheckState;
  onCheck: () => void;
  onApply: () => void;
  onForce: () => void;
}): JSX.Element {
  if (check === "updated") {
    return (
      <>
        <p className="src" style={{ textAlign: "center", color: "var(--ok-ink)" }}>{t("update.ready")}</p>
        <button className="btn btn-primary" onClick={onApply}>
          <span className="ms">restart_alt</span> {t("update.reload")}
        </button>
      </>
    );
  }

  const message =
    check === "current" ? t("update.current", { version: APP_VERSION }) : check === "unsupported" ? t("update.unsupported") : null;

  return (
    <>
      <button className="btn btn-ghost" disabled={check === "checking"} onClick={onCheck}>
        <span className="ms">refresh</span> {check === "checking" ? t("update.checking") : t("update.check")}
      </button>
      {message && (
        <p className="src" style={{ textAlign: "center" }}>{message}</p>
      )}
      {/* Last-resort: pull the freshest build even when the worker hasn't flagged one (long-open session). */}
      <button className="link-btn" style={{ alignSelf: "center" }} onClick={onForce}>
        <span className="ms" style={{ fontSize: 16 }}>sync</span> {t("update.force")}
      </button>
    </>
  );
}

const rowButton: React.CSSProperties = {
  appearance: "none",
  background: "transparent",
  border: "none",
  width: "100%",
  textAlign: "left",
  cursor: "pointer",
  color: "inherit",
};
