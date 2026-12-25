import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./ErrorBoundary";
import { RouteFallback } from "./RouteFallback";

/**
 * Layout shell for public guide routes — provides the `.app` + `.scr` scroll
 * container that body (overflow:hidden) + the app shell require for scrolling.
 *
 * Guide routes sit outside RequireOnboarding (no festival selection needed)
 * and outside StackLayout (which is behind RequireOnboarding). This layout
 * replicates the StackLayout structure without the onboarding gate.
 */
export function GuideLayout(): JSX.Element {
  const { pathname } = useLocation();
  return (
    <div className="app">
      <main className="scr route-fade" id="main" tabIndex={-1} key={pathname}>
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
