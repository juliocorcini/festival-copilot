/**
 * Transport conflict tooling (LEIA step 07).
 *
 * - Plan integration: tight walks between consecutive locked sets (timetable editions).
 * - Last-show vs boarding deadline calculator (shuttle / ride conflict).
 */

import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useLanguage } from "../app/settings";
import { useT } from "../i18n";
import type { PlanSlot } from "../domain/types";
import type { TravelMatrix } from "../domain/types";

const MIN = 60_000;

// ---------------------------------------------------------------------------
// Plan: stage-to-stage tight arrival
// ---------------------------------------------------------------------------

export interface PlanTransportConflict {
  setId: string;
  fromSetId: string;
  walkMinutes: number;
  bufferMinutes: number;
  shortfallMinutes: number;
}

/** Flag sets that start before you can arrive (prev end + walk + buffer). */
export function detectPlanTransportConflicts(
  slots: PlanSlot[],
  travel: TravelMatrix,
  bufferMinutes = 5,
): PlanTransportConflict[] {
  if (slots.length < 2) return [];
  const sorted = [...slots].sort((a, b) => a.startMs - b.startMs);
  const conflicts: PlanTransportConflict[] = [];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const next = sorted[i]!;
    const walk = Math.max(0, travel.minutesBetween(prev.stageId, next.stageId));
    const arrivalMs = prev.endMs + walk * MIN;
    const latestOk = next.startMs - bufferMinutes * MIN;
    if (arrivalMs > latestOk) {
      conflicts.push({
        setId: next.setId,
        fromSetId: prev.setId,
        walkMinutes: walk,
        bufferMinutes,
        shortfallMinutes: Math.ceil((arrivalMs - latestOk) / MIN),
      });
    }
  }
  return conflicts;
}

export function conflictForSet(
  conflicts: PlanTransportConflict[],
  setId: string,
): PlanTransportConflict | undefined {
  return conflicts.find((c) => c.setId === setId);
}

interface TransportConflictIconProps {
  conflict: PlanTransportConflict | undefined;
  lang: "en" | "pt";
  style?: CSSProperties;
}

/** Warning icon for a plan row — coordinator renders next to set title when conflict exists. */
export function TransportConflictIcon({ conflict, lang: _lang, style }: TransportConflictIconProps): JSX.Element | null {
  if (!conflict) return null;
  const t = useT();
  const title = t("transport.iconTitle").replace("{walk}", String(conflict.walkMinutes)).replace("{buffer}", String(conflict.bufferMinutes));
  return (
    <span
      className="ms"
      title={title}
      aria-label={title}
      data-testid={`transport-conflict-${conflict.setId}`}
      style={{ color: "var(--warn, #e8a020)", fontSize: 18, ...style }}
    >
      warning
    </span>
  );
}

interface PlanTransportConflictListProps {
  slots: PlanSlot[];
  travel: TravelMatrix;
  bufferMinutes?: number;
  lang?: "en" | "pt";
}

/** Summary banner for My Plan — only meaningful when conflicts.length > 0. */
export function PlanTransportConflictBanner({
  slots,
  travel,
  bufferMinutes = 5,
  lang: _lang = "en",
}: PlanTransportConflictListProps): JSX.Element | null {
  const t = useT();
  const conflicts = useMemo(() => detectPlanTransportConflicts(slots, travel, bufferMinutes), [slots, travel, bufferMinutes]);
  if (conflicts.length === 0) return null;

  return (
    <div className="glass" data-testid="plan-transport-conflicts" style={{ padding: 12, marginBottom: 12, fontSize: 14 }}>
      <span className="ms" style={{ color: "var(--warn, #e8a020)", verticalAlign: "middle" }}>
        warning
      </span>{" "}
      {t("transport.planConflicts").replace("{count}", String(conflicts.length))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Last show vs ride (LEIA pure formula)
// ---------------------------------------------------------------------------

export interface LastShowConflict {
  timeLostMs: number;
  departureTime: string;
  fullConflict: boolean;
  isSimulation: boolean;
}

export function calculateLastShowConflict(
  showStartMs: number,
  showEndMs: number,
  boardingDeadlineMs: number | null,
  walkMinutes: number,
  marginMinutes: number,
  hasPublishedDeadline = true,
): LastShowConflict | null {
  if (boardingDeadlineMs === null) return null;
  if (!Number.isFinite(showStartMs) || !Number.isFinite(showEndMs) || !Number.isFinite(boardingDeadlineMs)) return null;
  if (!Number.isFinite(walkMinutes) || walkMinutes < 0) return null;
  if (!Number.isFinite(marginMinutes) || marginMinutes < 0) return null;

  const walkMs = walkMinutes * MIN;
  const marginMs = marginMinutes * MIN;
  const departureMs = boardingDeadlineMs - walkMs - marginMs;
  const timeLostMs = Math.max(0, showEndMs - Math.max(showStartMs, departureMs));
  const fullConflict = departureMs <= showStartMs;

  return {
    timeLostMs,
    departureTime: new Date(departureMs).toISOString(),
    fullConflict,
    isSimulation: !hasPublishedDeadline,
  };
}

/** Default festival timezone (Tomorrowland Brasil 2027). */
const DEFAULT_FESTIVAL_TZ = "America/Sao_Paulo";

/**
 * Get the UTC offset in minutes for a timezone at a given instant.
 * Returns e.g. -180 for America/Sao_Paulo (UTC−3), +120 for Europe/Brussels (CEST).
 */
function getTzOffsetMinutes(tz: string, at: Date): number {
  const f = (zone: string): number => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(at);
    const get = (type: string) => parseInt(parts.find((p) => p.type === type)!.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  };
  return Math.round((f(tz) - f("UTC")) / 60_000);
}

/** Advance a YYYY-MM-DD date string by one day. */
function nextDay(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().split("T")[0]!;
}

/**
 * Parse HH:MM in the FESTIVAL timezone (not the device timezone).
 * Hours < 6 roll to the next calendar day (madrugada).
 *
 * This ensures a user in New York planning a São Paulo festival sees
 * "23:40 BRT" as 02:40 UTC, regardless of their device clock.
 */
function timeToMs(hhmm: string, refDate: string, tz: string = DEFAULT_FESTIVAL_TZ): number | null {
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;

  const day = h < 6 ? nextDay(refDate) : refDate;
  const refInstant = new Date(day + "T12:00:00Z");
  const offsetMin = getTzOffsetMinutes(tz, refInstant);
  const sign = offsetMin >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMin);
  const offsetStr = `${sign}${String(Math.floor(absMin / 60)).padStart(2, "0")}:${String(absMin % 60).padStart(2, "0")}`;

  return new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00${offsetStr}`).getTime();
}

/** Format an ISO timestamp as HH:MM in the festival timezone. */
function formatTimeInTz(iso: string, tz: string = DEFAULT_FESTIVAL_TZ): string {
  const dt = new Date(iso);
  return dt.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatMinutes(ms: number): string {
  const mins = Math.round(ms / MIN);
  if (mins < 60) return `${mins}min`;
  const h = Math.floor(mins / 60);
  const rm = mins % 60;
  return rm > 0 ? `${h}h${rm}min` : `${h}h`;
}

// Transport conflict labels are now in i18n (transport.ride.* keys).

export function LastShowConflictPanel({
  referenceDate,
  festivalTz,
}: {
  referenceDate?: string;
  festivalTz?: string;
}): JSX.Element {
  useLanguage(); // ensure re-render on language change
  const t = useT();
  const refDate = referenceDate ?? new Date().toISOString().split("T")[0]!;

  // Unknown timezone: show prompt instead of silently using BRT
  if (!festivalTz) {
    return (
      <section data-testid="transport-conflict-ride">
        <h4 style={{ marginTop: 0 }}>{t("transport.ride.title")}</h4>
        <p className="row-sub" data-testid="conflict-no-tz">
          {t("transport.ride.noTimezone")}
        </p>
      </section>
    );
  }

  const [showStart, setShowStart] = useState("23:45");
  const [showEnd, setShowEnd] = useState("00:20");
  const [deadline, setDeadline] = useState("00:30");
  const [walkMin, setWalkMin] = useState("20");
  const [marginMin, setMarginMin] = useState("10");
  const [isPublished, setIsPublished] = useState(true);

  const conflict = useMemo(() => {
    const startMs = timeToMs(showStart, refDate, festivalTz);
    const endMs = timeToMs(showEnd, refDate, festivalTz);
    const deadlineMs = timeToMs(deadline, refDate, festivalTz);
    const walk = parseInt(walkMin, 10);
    const margin = parseInt(marginMin, 10);
    if (startMs === null || endMs === null || deadlineMs === null) return null;
    if (!Number.isFinite(walk) || !Number.isFinite(margin)) return null;
    return calculateLastShowConflict(startMs, endMs, deadlineMs, walk, margin, isPublished);
  }, [showStart, showEnd, deadline, walkMin, marginMin, isPublished, refDate, festivalTz]);

  const handleDigits = useCallback((setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value.replace(/\D/g, ""));
  }, []);

  return (
    <section data-testid="transport-conflict-ride">
      <h4 style={{ marginTop: 0 }}>{t("transport.ride.title")}</h4>
      <p className="row-sub" style={{ marginBottom: 12 }}>
        {t("transport.ride.subtitle")}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label={t("transport.ride.showStart")}>
          <input className="block-input" type="time" value={showStart} onChange={(e) => setShowStart(e.target.value)} data-testid="conflict-show-start" />
        </Field>
        <Field label={t("transport.ride.showEnd")}>
          <input className="block-input" type="time" value={showEnd} onChange={(e) => setShowEnd(e.target.value)} data-testid="conflict-show-end" />
        </Field>
        <Field label={t("transport.ride.deadline")}>
          <input className="block-input" type="time" value={deadline} onChange={(e) => setDeadline(e.target.value)} data-testid="conflict-deadline" />
        </Field>
        <Field label={t("transport.ride.walk")}>
          <input className="block-input" type="number" min={0} value={walkMin} onChange={handleDigits(setWalkMin)} data-testid="conflict-walk" />
        </Field>
        <Field label={t("transport.ride.margin")}>
          <input className="block-input" type="number" min={0} value={marginMin} onChange={handleDigits(setMarginMin)} data-testid="conflict-margin" />
        </Field>
        <div style={{ display: "flex", alignItems: "end", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className={`chip ${isPublished ? "on" : ""}`} onClick={() => setIsPublished(true)}>
            {t("transport.ride.published")}
          </button>
          <button type="button" className={`chip ${!isPublished ? "on" : ""}`} onClick={() => setIsPublished(false)}>
            {t("transport.ride.estimated")}
          </button>
        </div>
      </div>
      {conflict && (
        <div style={{ marginTop: 16, padding: 12 }} className="glass" data-testid="conflict-result">
          {conflict.timeLostMs === 0 ? (
            <p>✓ {t("transport.ride.noConflict")}</p>
          ) : conflict.fullConflict ? (
            <p>⚠ {t("transport.ride.fullConflict")}</p>
          ) : (
            <p>⚠ {t("transport.ride.conflict").replace("{time}", formatMinutes(conflict.timeLostMs))}</p>
          )}
          <p className="row-sub">
            {t("transport.ride.mustLeave")} {formatTimeInTz(conflict.departureTime, festivalTz)}
          </p>
          {conflict.isSimulation && <p className="row-sub" style={{ fontStyle: "italic" }}>{t("transport.ride.simulation")}</p>}
        </div>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="block-field">
      <label className="block-label">{label}</label>
      {children}
    </div>
  );
}