import { type CSSProperties, useMemo } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useT, type MessageKey } from "../i18n";
import { haptic } from "../lib/haptics";
import { useLineupLegacy as useLineup } from "../data/useLineup";
import { festivalDataState } from "../domain/dataState";

interface Tab { to: string; end: boolean; icon: string; label: MessageKey; requiresTimetable?: boolean }

// DEC-032 + SA2: Lineup is always a tab; Timetable is reached via ViewSwitch on Lineup/Timetable screens.
const ALL_TABS: Tab[] = [
  { to: "/", end: true, icon: "bolt", label: "nav.now" },
  { to: "/lineup", end: false, icon: "groups", label: "nav.lineup" },
  { to: "/plan", end: false, icon: "event_available", label: "nav.myPlan", requiresTimetable: true },
  { to: "/map", end: false, icon: "map", label: "nav.map" },
  { to: "/squad", end: false, icon: "group", label: "nav.squad" },
];

function isLineupOrTimetablePath(pathname: string): boolean {
  return (
    pathname === "/lineup" ||
    pathname.startsWith("/lineup/") ||
    pathname === "/timetable" ||
    pathname.startsWith("/timetable/")
  );
}

export function BottomNav(): JSX.Element {
  const t = useT();
  const { pathname } = useLocation();
  const { lineup } = useLineup();

  // DEC-052/P1: hide My Plan when no timetable (lineup_only). Lineup tab stays; Timetable via ViewSwitch.
  const dataState = lineup ? festivalDataState(lineup.hasLineup, lineup.hasTimetable) : null;
  const hasTimetable = dataState === "timetable";
  const tabs = useMemo(
    () => ALL_TABS.filter((tab) => !tab.requiresTimetable || hasTimetable),
    [hasTimetable],
  );

  const activeIndex = (() => {
    if (pathname === "/") return 0;
    if (isLineupOrTimetablePath(pathname)) {
      const lineupIdx = tabs.findIndex((tab) => tab.to === "/lineup");
      return lineupIdx >= 0 ? lineupIdx : -1;
    }
    const i = tabs.findIndex((tab) => tab.to !== "/" && pathname.startsWith(tab.to));
    return i; // -1 on non-tab paths → indicator hidden
  })();

  const tabCount = tabs.length;

  return (
    <nav className="nav" aria-label="Primary">
      <span
        className="nav-ind"
        aria-hidden="true"
        style={
          {
            "--active": activeIndex,
            "--tab-count": tabCount,
            opacity: activeIndex < 0 ? 0 : 1,
          } as CSSProperties
        }
      />
      {tabs.map((tab, i) => {
        const isCurrent = i === activeIndex;
        const lineupTab = tab.to === "/lineup";
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              (lineupTab ? isLineupOrTimetablePath(pathname) : isActive) ? "navitem active" : "navitem"
            }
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
