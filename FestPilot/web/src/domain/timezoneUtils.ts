/**
 * Timezone math utilities (extracted from TransportConflict.tsx for testability).
 * Zero behavioral change — these are the exact same functions, minus the
 * DEFAULT_FESTIVAL_TZ default parameter (now required).
 */

const MIN = 60_000;

/** UTC offset in minutes for a timezone at a given instant. */
export function getTzOffsetMinutes(tz: string, at: Date): number {
  const f = (zone: string): number => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(at);
    const get = (type: string) => parseInt(parts.find((p) => p.type === type)!.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  };
  return Math.round((f(tz) - f("UTC")) / MIN);
}

/** Advance a YYYY-MM-DD date string by one day. */
export function nextDay(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().split("T")[0]!;
}

/** Parse HH:MM in a specific timezone → UTC ms. Hours < 6 roll to next day. */
export function timeToMs(hhmm: string, refDate: string, tz: string): number | null {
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

/** Format an ISO timestamp as HH:MM in a specific timezone. */
export function formatTimeInTz(iso: string, tz: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false,
  });
}
