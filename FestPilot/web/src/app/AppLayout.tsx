import { Suspense, useEffect, useMemo } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { BottomNav } from "./BottomNav";
import { ErrorBoundary } from "./ErrorBoundary";
import { RouteFallback } from "./RouteFallback";
import { prefetchPrimaryTabs } from "./prefetchRoutes";
import { useLineupLegacy as useLineup } from "../data/useLineup";
import { useFavorites } from "../data/localStore";
import { imageByActKey } from "../domain/lineup";
import { useKeepFavoritePhotos } from "../lib/usePhotoPrefetch";
import { ArtistSheetProvider } from "../ui/useArtistSheet";
import { useActiveEdition } from "../data/companionStore";

/** Shell for the 5 primary tabs: scrollable content + persistent bottom nav. */
export function AppLayout(): JSX.Element {
  // Load companion store (Step 02): triggers V1 → companion migration on first post-onboarding
  // mount. The active edition key is set here and available to any child component.
  const { activeEditionKey } = useActiveEdition();

  // Pin favorites' photos offline (IMG-5): mounted here so it spans every primary tab. Reuses the
  // domain `imageByActKey` map (actKey → photo) — no new lineup math.
  const { lineup } = useLineup();
  const favorites = useFavorites(lineup?.festival.id);
  const imageByKey = useMemo(
    () => (lineup ? imageByActKey(lineup.performances) : new Map<string, string | null>()),
    [lineup]
  );
  useKeepFavoritePhotos(imageByKey, favorites.keys);

  // Warm the lazy Map/Squad tab chunks on idle so their first tap is instant (completes the
  // v0.31.0 code-split). Respects Save-Data / 2g and runs once — see prefetchRoutes.
  useEffect(() => {
    prefetchPrimaryTabs();
  }, []);

  // Re-key the scroll container by route so each tab fades in (route-fade) and starts at the top,
  // instead of a hard cut. Keying `<main>` (not a wrapper) keeps the height chain intact for
  // full-height screens (timetable/map). The fade is opacity-only (see styles.css) so it never
  // creates a containing block that would break the fixed view-switch dock / Artist Sheet.
  const { pathname } = useLocation();

  // ArtistSheetProvider spans every primary tab so any surface can open the Artist Detail Sheet
  // (ART-6). The sheet renders as a direct child of `.app`, overlaying the bottom nav (z-index 50).
  return (
    <div className="app">
      <ArtistSheetProvider key={activeEditionKey ?? "none"} lineup={lineup}>
        <main className="scr route-fade" id="main" tabIndex={-1} key={`${activeEditionKey ?? "none"}:${pathname}`}>
          <ErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
        <BottomNav />
      </ArtistSheetProvider>
    </div>
  );
}
