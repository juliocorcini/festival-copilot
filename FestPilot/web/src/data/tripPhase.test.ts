/**
 * [FP06-HOME] Trip phase determination — unit tests for LEIA Gate 06 P0.
 *
 * Tests the pure function determineTripPhase with injectable clock (the `now` param).
 * LEIA requires: "função pura de prioridade com relógio injetável".
 * Tests each phase: pre-trip, week-before, arrival-day, festival-day, last-day, post-festival, unknown.
 *
 * Also tests daysUntilDate with the same injectable clock.
 *
 * Target path: web/src/data/tripPhase.test.ts (new file)
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  determineTripPhase,
  daysUntilDate,
  type TripPhase,
} from "./useCompanion";

// ---------------------------------------------------------------------------
// Fixtures: TML Brasil 2027 (Apr 30 – May 2)
// ---------------------------------------------------------------------------

const FESTIVAL_START = "2027-04-30T12:00:00-03:00";
const FESTIVAL_END = "2027-05-02T06:00:00-03:00";
const ARRIVAL_DATE = "2027-04-29"; // typical: arrive day before

/** Create a Date at a specific point in America/Sao_Paulo time zone. */
function clock(isoOrDesc: string): Date {
  return new Date(isoOrDesc);
}

// ---------------------------------------------------------------------------
// [FP06-HOME] determineTripPhase — all 7 phases with fixed clock
// ---------------------------------------------------------------------------

describe("[FP06-HOME] determineTripPhase with injectable clock", () => {
  it("pre-trip: 3 weeks before festival → 'pre-trip'", () => {
    const now = clock("2027-04-10T10:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("pre-trip" satisfies TripPhase);
  });

  it("pre-trip: 8 days before → still 'pre-trip' (not yet 7 days)", () => {
    const now = clock("2027-04-22T10:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("pre-trip");
  });

  it("week-before: exactly 7 days before festival start → 'week-before'", () => {
    const now = clock("2027-04-23T12:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("week-before");
  });

  it("week-before: 3 days before festival start → 'week-before'", () => {
    const now = clock("2027-04-27T10:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("week-before");
  });

  it("arrival-day: the day of arrival (Apr 29), before festival start → 'arrival-day'", () => {
    const now = clock("2027-04-29T14:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("arrival-day");
  });

  it("festival-day: during festival (Apr 30 evening) → 'festival-day'", () => {
    const now = clock("2027-04-30T22:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("festival-day");
  });

  it("festival-day: May 1 (middle day) → 'festival-day'", () => {
    const now = clock("2027-05-01T15:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("festival-day");
  });

  it("last-day: within 12h of festival end → 'last-day'", () => {
    // Festival ends May 2 at 06:00. 12h before = May 1 at 18:00.
    // But the logic is daysToEnd <= 0.5 (12h), so checking May 2 at 00:00 (6h to end).
    const now = clock("2027-05-02T00:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("last-day");
  });

  it("post-festival: May 3 → 'post-festival'", () => {
    const now = clock("2027-05-03T10:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE))
      .toBe("post-festival");
  });

  it("post-festival: last show after midnight (May 2 at 03:00), festival over at 06:00 → still festival", () => {
    // This is the madrugada case. 03:00 on May 2 is before the 06:00 end.
    const now = clock("2027-05-02T03:00:00-03:00");
    const phase = determineTripPhase(now, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE);
    // daysToEnd = (06:00 - 03:00) / 86400000 = 0.125 → <= 0.5 → "last-day"
    expect(phase).toBe("last-day");
  });

  it("unknown: no festival dates → 'unknown'", () => {
    const now = clock("2027-04-30T10:00:00-03:00");
    expect(determineTripPhase(now)).toBe("unknown");
    expect(determineTripPhase(now, undefined, undefined)).toBe("unknown");
  });

  it("unknown: only start date, no end → 'unknown'", () => {
    const now = clock("2027-04-30T10:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START)).toBe("unknown");
  });

  it("without arrival date: week-before still works from festival dates", () => {
    const now = clock("2027-04-25T10:00:00-03:00");
    expect(determineTripPhase(now, FESTIVAL_START, FESTIVAL_END))
      .toBe("week-before");
  });

  it("without arrival date: cannot determine arrival-day, falls to week-before", () => {
    const now = clock("2027-04-29T14:00:00-03:00");
    // Without arrivalDate, the function can't distinguish arrival-day from week-before
    // daysToStart = (Apr 30 12:00 - Apr 29 14:00) / 86400000 ≈ 0.92 → <= 7 → "week-before"
    const phase = determineTripPhase(now, FESTIVAL_START, FESTIVAL_END);
    expect(phase).toBe("week-before");
  });

  it("browser in different timezone: UTC clock still computes correctly", () => {
    // Simulate a user in UTC checking festival in -03:00
    const nowUtc = new Date("2027-05-01T00:00:00Z"); // = Apr 30 21:00 BRT → during festival
    const phase = determineTripPhase(nowUtc, FESTIVAL_START, FESTIVAL_END, ARRIVAL_DATE);
    expect(phase).toBe("festival-day");
  });
});

// ---------------------------------------------------------------------------
// [FP06-HOME] daysUntilDate — countdown with injectable clock
// ---------------------------------------------------------------------------

describe("[FP06-HOME] daysUntilDate with injectable clock", () => {
  it("7 days before arrival → 7", () => {
    const now = clock("2027-04-22T10:00:00-03:00");
    expect(daysUntilDate("2027-04-29", now)).toBe(7);
  });

  it("same day as arrival → 0", () => {
    const now = clock("2027-04-29T10:00:00-03:00");
    // Math.ceil may produce -0 for small negative values; both -0 and 0 are correct
    const result = daysUntilDate("2027-04-29", now);
    expect(result).not.toBeNull();
    expect(result! + 0).toBe(0);
  });

  it("day after arrival → -1", () => {
    const now = clock("2027-04-30T10:00:00-03:00");
    expect(daysUntilDate("2027-04-29", now)).toBe(-1);
  });

  it("30 days before → 30", () => {
    const now = clock("2027-03-30T10:00:00-03:00");
    expect(daysUntilDate("2027-04-29", now)).toBe(30);
  });

  it("undefined date → null", () => {
    expect(daysUntilDate(undefined, new Date())).toBeNull();
  });

  it("invalid date string → null", () => {
    expect(daysUntilDate("not-a-date", new Date())).toBeNull();
  });

  it("empty string → null", () => {
    expect(daysUntilDate("", new Date())).toBeNull();
  });
});
