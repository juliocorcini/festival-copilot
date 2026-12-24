/**
 * Intent picker (Step 03): "What would you like to do first?"
 *
 * Shown after festival selection when the user has not yet chosen an intent.
 * Three paths: trip planning, music/lineup, or join friends.
 * Choosing trip or squad marks onboarding as completed immediately.
 * Choosing music continues to the music flow (/onboarding/music).
 *
 * This screen reads the companion store for the active edition and records the
 * chosen intent. No progress bar — just a clean choice.
 */
import { useNavigate, useSearchParams } from "react-router-dom";
import { useT } from "../../i18n";
import {
  useEditionProgress,
  useActiveEdition,
  type EntryIntent,
} from "../../data/companionStore";
import { useOnboarding } from "../../data/localStore";
import { resolvePersistedFestivalId } from "../../data/lineupCache";
import { resolveOnboardingNext } from "../../app/onboardingRedirect";

export function IntentScreen(): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { save: saveOnboarding, onboarding } = useOnboarding();
  const festivalId = resolvePersistedFestivalId();
  const { activeEditionKey } = useActiveEdition();
  const editionKey = activeEditionKey ?? festivalId;
  const { setIntent } = useEditionProgress(editionKey);

  // If no festival selected, go back to festival selection.
  if (!festivalId && !editionKey) {
    navigate("/onboarding", { replace: true });
    return <></>;
  }

  const choose = (intent: EntryIntent): void => {
    setIntent(intent);

    switch (intent) {
      case "music":
        navigate("/onboarding/music", { replace: true });
        break;

      case "trip":
        // Mark onboarding as completed — the trip section lives in /plan.
        if (onboarding) {
          saveOnboarding({
            ...onboarding,
            completed: true,
          });
        }
        navigate(resolveOnboardingNext(searchParams.get("next")) || "/plan?section=trip", {
          replace: true,
        });
        break;

      case "squad":
        // Mark onboarding as completed — the squad flow handles identity/join itself.
        if (onboarding) {
          saveOnboarding({
            ...onboarding,
            completed: true,
          });
        }
        navigate(
          resolveOnboardingNext(searchParams.get("next")) || "/squad/join",
          { replace: true },
        );
        break;
    }
  };

  return (
    <div className="ob">
      <div className="ob-body">
        <div className="ob-head" style={{ marginBottom: 8 }}>
          <h1>{t("intent.title")}</h1>
          <p className="row-sub">{t("intent.subtitle")}</p>
        </div>

        <div className="ob-options" data-testid="intent-options">
          <button
            className="opt"
            data-intent="music"
            onClick={() => choose("music")}
          >
            <span className="opt-ico">
              <span className="ms">music_note</span>
            </span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.music")}</span>
              <span className="opt-sub">{t("intent.musicSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>

          <button
            className="opt"
            data-intent="trip"
            onClick={() => choose("trip")}
          >
            <span className="opt-ico">
              <span className="ms">flight_takeoff</span>
            </span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.trip")}</span>
              <span className="opt-sub">{t("intent.tripSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>

          <button
            className="opt"
            data-intent="squad"
            onClick={() => choose("squad")}
          >
            <span className="opt-ico">
              <span className="ms">group</span>
            </span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.squad")}</span>
              <span className="opt-sub">{t("intent.squadSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>
        </div>
      </div>
    </div>
  );
}
