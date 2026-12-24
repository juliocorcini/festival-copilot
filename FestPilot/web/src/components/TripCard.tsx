/**
 * "Your trip" summary for the Now / Home screen (LEIA step 06).
 * Renders null when the active edition has no trip data worth showing.
 */

import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { EditionKey } from "../domain/edition";
import { useLanguage } from "../app/settings";
import {
  checklistProgress,
  daysUntilDate,
  determineTripPhase,
  hasTripSummary,
  useTrip,
} from "../data/useCompanion";

export interface TripCardProps {
  editionKey: EditionKey;
  /** Injectable clock for tests (LEIA FP06-HOME). */
  now?: Date;
  festivalStart?: string | null;
  festivalEnd?: string | null;
  /** Target route when card is tapped (coordinator may use /trip or /plan?section=trip). */
  tripRoute?: string;
}

const PHASE_ICON: Record<string, string> = {
  "pre-trip": "flight_takeoff",
  "week-before": "calendar_month",
  "arrival-day": "luggage",
  "festival-day": "celebration",
  "last-day": "nightlife",
  "post-festival": "home",
  unknown: "flight_takeoff",
};

export function TripCard({
  editionKey,
  now = new Date(),
  festivalStart = null,
  festivalEnd = null,
  tripRoute = "/trip",
}: TripCardProps): JSX.Element | null {
  const navigate = useNavigate();
  const { language: lang } = useLanguage();
  const { trip, tripPersisted } = useTrip(editionKey);

  const show = hasTripSummary(trip, tripPersisted);
  const { done, total } = checklistProgress(trip.checklist);
  const daysUntil = daysUntilDate(trip.arrivalDate, now);

  const phase = useMemo(
    () => determineTripPhase(now, festivalStart ?? undefined, festivalEnd ?? undefined, trip.arrivalDate),
    [now, festivalStart, festivalEnd, trip.arrivalDate],
  );

  if (!show) return null;

  const title = lang === "pt" ? "Sua viagem" : "Your trip";
  const countdown =
    daysUntil !== null
      ? daysUntil > 0
        ? lang === "pt"
          ? `${daysUntil} dia(s) até a ida`
          : `${daysUntil} day(s) until departure`
        : daysUntil === 0
          ? lang === "pt"
            ? "Ida hoje"
            : "Leaving today"
          : lang === "pt"
            ? "Viagem em andamento"
            : "Trip in progress"
      : null;

  return (
    <section
      className="glass list-card tappable"
      data-testid="trip-card"
      role="button"
      tabIndex={0}
      onClick={() => navigate(tripRoute)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          navigate(tripRoute);
        }
      }}
      style={{ cursor: "pointer", marginBottom: 12 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="ms" style={{ fontSize: 26, color: "var(--accent)" }}>
          {PHASE_ICON[phase] ?? "flight_takeoff"}
        </span>
        <div style={{ flex: 1 }}>
          <span className="row-title" style={{ display: "block" }}>
            {title}
          </span>
          {countdown && (
            <span className="row-sub" data-testid="trip-card-countdown">
              {countdown}
            </span>
          )}
          {total > 0 && (
            <span className="row-sub" style={{ display: "block" }} data-testid="trip-card-checklist">
              {lang === "pt" ? "Checklist" : "Checklist"}: {done}/{total}{" "}
              {lang === "pt" ? "itens" : "packed"}
            </span>
          )}
        </div>
        <span className="ms" style={{ color: "var(--muted)" }}>
          chevron_right
        </span>
      </div>
    </section>
  );
}