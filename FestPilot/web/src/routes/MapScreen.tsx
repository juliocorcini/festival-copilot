import { useActiveEdition } from "../data/companionStore";
import { useLineupLegacy } from "../data/useLineup";
import { isApiEdition } from "../domain/edition";
import { MapView } from "../map/MapView";

/**
 * Map tab. Resolves the active edition's festival ID and passes it to MapView.
 *
 * P0-02 fix: when activeEditionKey is null (user hasn't completed onboarding, or
 * navigated directly to /map), fall back to the lineup legacy resolver which
 * auto-resolves the first festival from the API. This matches how lineup/pois
 * already resolve their festival — without it, the map shows "unavailable" while
 * the lineup tab works fine.
 *
 * Guide-only editions still correctly produce undefined (no map).
 */
export function MapScreen(): JSX.Element {
  const { activeEditionKey } = useActiveEdition();
  const { lineup } = useLineupLegacy();

  // Three cases:
  // 1. activeEditionKey is a festival ULID → use it directly
  // 2. activeEditionKey is "guide:xxx" → no map, pass undefined
  // 3. activeEditionKey is null (no onboarding) → fall back to lineup's festival
  const festivalId = activeEditionKey && isApiEdition(activeEditionKey)
    ? activeEditionKey
    : !activeEditionKey
      ? lineup?.festival.id
      : undefined;

  return (
    <div className="screen-map">
      <MapView festivalId={festivalId} />
    </div>
  );
}
