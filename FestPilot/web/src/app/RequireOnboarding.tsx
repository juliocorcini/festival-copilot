import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useOnboarding, loadStore } from "../data/localStore";
import { useActiveEdition } from "../data/companionStore";
import { resolvePersistedFestivalId } from "../data/lineupCache";
import { onboardingPath } from "./onboardingRedirect";

/**
 * Gate the main app behind onboarding (Step 03 multi-path).
 *
 * Three states:
 * 1. No festival selected → redirect to /onboarding (festival selector).
 * 2. Festival selected but onboarding not completed → redirect to /onboarding/start (intent).
 * 3. Onboarding completed → allow through to the app.
 *
 * The attempted path is carried as `?next=` so deep links (notably a squad invite `/j/:token`)
 * survive the redirect and resume after onboarding.
 *
 * Music completion is NOT a universal gate — the user can enter the app after picking any intent
 * (trip, music, or squad). Music flow is optional (LEIA Step 03).
 */
export function RequireOnboarding(): JSX.Element {
  const { onboarding } = useOnboarding();
  const { activeEditionKey } = useActiveEdition();
  const location = useLocation();

  const festivalId = resolvePersistedFestivalId() ?? onboarding?.festivalId;
  const hasFestival = !!festivalId || !!activeEditionKey;

  // Check both React state AND localStorage directly. The localStorage check covers the
  // same-tick navigation edge where saveOnboarding + navigate run in the same event handler
  // and React's batched state update hasn't flushed to RequireOnboarding's hook yet.
  const persisted = loadStore().onboarding;
  if (festivalId && ((onboarding?.festivalId === festivalId && onboarding.completed) || (persisted?.festivalId === festivalId && persisted.completed))) {
    return <Outlet />;
  }

  // Build the ?next= suffix for deep link preservation.
  const attempted = location.pathname + location.search;
  const suffix = attempted && attempted !== "/" ? `?next=${encodeURIComponent(attempted)}` : "";

  if (!hasFestival) {
    // State 1: no festival at all → festival selector.
    return <Navigate to={`/onboarding${suffix}`} replace />;
  }

  // State 2: festival selected but not completed → intent picker.
  return <Navigate to={festivalId ? onboardingPath("start", festivalId, attempted) : `/onboarding/start${suffix}`} replace />;
}
