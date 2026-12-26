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
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useT } from "../../i18n";
import {
  useEditionProgress,
  type EntryIntent,
} from "../../data/companionStore";
import { useOnboarding, loadStore } from "../../data/localStore";
import { onboardingPath, safeNext, withAutoJoin } from "../../app/onboardingRedirect";
import { useLineup, useResolvedFestivalId } from "../../data/useLineup";

export function IntentScreen(): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { save: saveOnboarding } = useOnboarding();
  const festivalId = useResolvedFestivalId();

  // Resolve festival slug: prefer lineup (accurate), fall back to persisted slug from onboarding.
  const { lineup } = useLineup(festivalId);
  const persistedSlug = (() => { try { return localStorage.getItem("fp.festival.slug") ?? ""; } catch { return ""; } })();
  const festivalSlug = lineup?.festival.slug || persistedSlug;
  const { setIntent, setChoices } = useEditionProgress(festivalId);

  // If no festival selected, go back to festival selection.
  if (!festivalId) return <Navigate to="/onboarding" replace />;
  if (searchParams.get("edition") && searchParams.get("edition") !== festivalId) {
    return <Navigate to={onboardingPath("start", festivalId, searchParams.get("next"))} replace />;
  }

  // Resolve a genuine deep link captured before onboarding (e.g. /j/:token).
  // safeNext rejects stale root "/" — only real deep links propagate.
  const rawNext = searchParams.get("next");
  const deepLink = safeNext(rawNext);

  const markCompleted = (): void => {
    // Read from localStorage directly to avoid stale React state (React 18 batching
    // may not have flushed the hook state from the previous screen's save yet).
    const current = loadStore().onboarding;
    const next = current?.festivalId === festivalId
      ? { ...current, completed: true }
      : { festivalId, weekendIds: [], dayKeys: [], completed: true };
    saveOnboarding(next);
    setChoices(next);
  };

  const choose = (intent: EntryIntent): void => {
    setIntent(intent);

    switch (intent) {
      case "music":
        // Preserve ?next= through the music flow so the deep link is restored at finish.
        navigate(onboardingPath("music", festivalId, rawNext), { replace: true });
        break;

      case "trip":
        markCompleted();
        // If there's a deep link (e.g. invite), resume it; otherwise go to standalone trip screen.
        navigate(deepLink ? withAutoJoin(deepLink) : "/trip", { replace: true });
        break;

      case "squad":
        markCompleted();
        // If there's a deep link, resume it; otherwise go to squad join.
        navigate(deepLink ? withAutoJoin(deepLink) : "/squad/join", { replace: true });
        break;

      case "guide": {
        markCompleted();
        navigate(deepLink ? withAutoJoin(deepLink) : `/f/${festivalSlug}/guide`, { replace: true });
        break;
      }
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
          <button className="opt" data-intent="music" onClick={() => choose("music")}>
            <span className="opt-ico"><span className="ms">music_note</span></span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.music")}</span>
              <span className="opt-sub">{t("intent.musicSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>

          <button className="opt" data-intent="trip" onClick={() => choose("trip")}>
            <span className="opt-ico"><span className="ms">flight_takeoff</span></span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.trip")}</span>
              <span className="opt-sub">{t("intent.tripSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>

          <button className="opt" data-intent="squad" onClick={() => choose("squad")}>
            <span className="opt-ico"><span className="ms">group</span></span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.squad")}</span>
              <span className="opt-sub">{t("intent.squadSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>

          <button className="opt" data-intent="guide" onClick={() => choose("guide" as EntryIntent)}>
            <span className="opt-ico"><span className="ms">auto_stories</span></span>
            <span className="opt-main">
              <span className="opt-title">{t("intent.guide")}</span>
              <span className="opt-sub">{t("intent.guideSub")}</span>
            </span>
            <span className="ms">chevron_right</span>
          </button>
        </div>
      </div>
    </div>
  );
}
