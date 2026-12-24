import { type CSSProperties, useMemo } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useT, type MessageKey } from "../i18n";
import { haptic } from "../lib/haptics";
import { useLineupLegacy as useLineup } from "../data/useLineup";
import { festivalDataState } from "../domain/dataState";

interface Tab { to: string; end: boolean; icon: string; label: MessageKey; requiresTimetable?: boolean }

// Base tab set (DEC-032). Lineup is NOT a tab (it's the fallback view when timetable is absent).
const ALL_TABS: Tab[] = [
  { to: "/", end: true, icon: "bolt", label: "nav.now" },
  { to: "/timetable", end: false, icon: "calendar_month", label: "nav.timetable", requiresTimetable: true },
  { to: "/plan", end: false, icon: "event_available", label: "nav.myPlan", requiresTimetable: true },
  { to: "/map", end: false, icon: "map", label: "nav.map" },
  { to: "/squad", end: false, icon: "group", label: "nav.squad" },
];

export function BottomNav(): JSX.Element {
  const t = useT();
  const { pathname } = useLocation();
  const { lineup } = useLineup();

  // DEC-052/P1: hide timetable/plan tabs when no timetable published (lineup_only or nothing).
  // Tabs auto-reappear when timetable arrives (lineup re-fetches).
  const dataState = lineup ? festivalDataState(lineup.hasLineup, lineup.hasTimetable) : null;
  const hasTimetable = dataState === "timetable";
  const tabs = useMemo(
    () => ALL_TABS.filter((tab) => !tab.requiresTimetable || hasTimetable),
    [hasTimetable],
  );

  const activeIndex = (() => {
    if (pathname === "/") return 0;
    const i = tabs.findIndex((tab) => tab.to !== "/" && pathname.startsWith(tab.to));
    return i; // -1 on non-tab paths → indicator hidden
  })();

  return (
    <nav className="nav" aria-label="Primary">
      <span
        className="nav-ind"
        aria-hidden="true"
        style={{ "--active": activeIndex, opacity: activeIndex < 0 ? 0 : 1 } as CSSProperties}
      />
      {tabs.map((tab, i) => {
        const isCurrent = i === activeIndex;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => (isActive ? "navitem active" : "navitem")}
            onClick={() => {
              if (!isCurrent) haptic("light");
            }}
          >
            <span className="ms">{tab.icon}</span>
            {t(tab.label)}
          </NavLink>
        );
      })}
    </nav>
  );
}
