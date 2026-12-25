/**
 * Onboarding entry (Step 03): festival selection only.
 *
 * The original 4-step linear flow is split into independent routes:
 *   /onboarding       → THIS screen (festival selection)
 *   /onboarding/start → IntentScreen (what do you want to do first?)
 *   /onboarding/music → MusicFlowScreen (weekend, days, swipe/grid)
 *
 * StepIdentity is no longer shown here — it moves to where it's actually needed
 * (squad join, group creation), per DEC-060 and LEIA Step 03.
 *
 * Festival discovery is explicit: the screen fetches the festival list and the user
 * confirms one. The selection is never implicit or order-dependent (LEIA Step 01).
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { FestivalDto } from "../../data/types";
import { api } from "../../data/api";
import { useOnboarding } from "../../data/localStore";
import {
  loadCompanionStore,
  saveCompanionStore,
  switchEdition,
  useActiveEdition,
} from "../../data/companionStore";
import { ErrorState, LoadingState } from "../../ui/states";
import { useT } from "../../i18n";

export function OnboardingScreen(): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { save: saveOnboarding } = useOnboarding();
  const { activeEditionKey } = useActiveEdition();

  const [festivals, setFestivals] = useState<FestivalDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(activeEditionKey);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.listFestivals()
      .then((list) => {
        if (cancelled) return;
        setFestivals(list);
        if (list.length === 1) setSelectedId(list[0].id);
      })
      .catch((err) => {
        if (!cancelled) setDiscoveryError(err instanceof Error ? err.message : String(err));
      });
    return () => { cancelled = true; };
  }, []);

  // Suggest a festival.
  const [suggesting, setSuggesting] = useState(false);
  const [value, setValue] = useState("");
  const [suggestState, setSuggestState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const submitSuggestion = (): void => {
    const trimmed = value.trim();
    if (trimmed.length < 2 || suggestState === "sending") return;
    setSuggestState("sending");
    api.suggestFestival(trimmed).then(() => setSuggestState("sent")).catch(() => setSuggestState("error"));
  };

  const proceed = (): void => {
    if (!selectedId) return;

    // Save the festival selection in companion store + V1 onboarding (minimal — just festivalId).
    const store = loadCompanionStore();
    const nextStore = switchEdition(store, selectedId);
    saveCompanionStore(nextStore);

    // Persist the slug for immediate guide navigation (before lineup API loads).
    const selectedFestival = festivals.find((f) => f.id === selectedId);
    if (selectedFestival?.slug) {
      try { localStorage.setItem("fp.festival.slug", selectedFestival.slug); } catch { /* storage disabled */ }
    }

    // Set a minimal V1 onboarding so RequireOnboarding knows a festival was chosen.
    // completed=false signals we still need the intent step.
    saveOnboarding({
      festivalId: selectedId,
      weekendIds: [],
      dayKeys: [],
      completed: false,
    });

    // Carry forward any deep link (e.g. /j/:token).
    const nextParam = searchParams.get("next");
    const suffix = nextParam ? `?next=${encodeURIComponent(nextParam)}` : "";
    navigate(`/onboarding/start${suffix}`, { replace: true });
  };

  if (festivals.length === 0 && !discoveryError) return <div className="ob"><LoadingState /></div>;
  if (discoveryError) {
    return <div className="ob"><ErrorState message={discoveryError} onRetry={() => window.location.reload()} /></div>;
  }

  return (
    <div className="ob">
      <div className="ob-body">
        <div className="ob-head">
          <h1>{t("ob.whichFestival")}</h1>
        </div>
        <div className="ob-options">
          {festivals.map((f) => (
            <button
              key={f.id}
              className={`opt${f.id === selectedId ? " sel" : ""}`}
              onClick={() => setSelectedId(f.id)}
            >
              <span className="opt-ico ob-fest-ico">
                <span className="ms">festival</span>
              </span>
              <span className="opt-main">
                <span className="opt-title">{f.name}</span>
              </span>
              <span className="ms check">check_circle</span>
            </button>
          ))}

          {!suggesting ? (
            <button className="opt" onClick={() => setSuggesting(true)}>
              <span className="opt-ico ob-suggest-ico">
                <span className="ms ob-suggest-ico-ms">add</span>
              </span>
              <span className="opt-main">
                <span className="opt-title ob-suggest-title">{t("ob.suggestFestival")}</span>
                <span className="opt-sub">{t("ob.suggestSub")}</span>
              </span>
            </button>
          ) : suggestState === "sent" ? (
            <div className="ob-suggest-done">
              <span className="ms">check_circle</span>
              <span>{t("ob.suggestThanks", { name: value.trim() })}</span>
            </div>
          ) : (
            <div className="ob-suggest">
              <input
                className="ob-suggest-input"
                value={value}
                onChange={(e) => { setValue(e.target.value); if (suggestState === "error") setSuggestState("idle"); }}
                onKeyDown={(e) => e.key === "Enter" && submitSuggestion()}
                placeholder={t("ob.suggestPlaceholder")}
                aria-label={t("ob.suggestPlaceholder")}
                maxLength={80}
                autoFocus
              />
              <button
                className="ob-suggest-send"
                type="button"
                disabled={value.trim().length < 2 || suggestState === "sending"}
                onClick={submitSuggestion}
              >
                {suggestState === "sending" ? t("ob.suggestSending") : t("ob.suggestSend")}
              </button>
              {suggestState === "error" && <div className="ob-suggest-err">{t("ob.suggestError")}</div>}
            </div>
          )}
        </div>
      </div>
      <div className="ob-foot">
        <button className="btn btn-primary" disabled={!selectedId} onClick={proceed}>{t("ob.continue")}</button>
      </div>
    </div>
  );
}
