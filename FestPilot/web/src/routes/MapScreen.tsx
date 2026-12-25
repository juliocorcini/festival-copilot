import { useActiveEdition } from "../data/companionStore";
import { isApiEdition } from "../domain/edition";
import { MapView } from "../map/MapView";

/** Map tab. Resolves the active edition's festival ID and passes it to MapView.
 * Guide-only editions have no map → MapView renders the "unavailable" fallback. */
export function MapScreen(): JSX.Element {
  const { activeEditionKey } = useActiveEdition();
  const festivalId = activeEditionKey && isApiEdition(activeEditionKey) ? activeEditionKey : undefined;

  return (
    <div className="screen-map">
      <MapView festivalId={festivalId} />
    </div>
  );
}
