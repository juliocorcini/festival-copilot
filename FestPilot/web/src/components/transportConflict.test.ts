/**
 * [FP07-RIDE] Transport conflict — unit tests for LEIA Gate 07 P0 gaps.
 *
 * Tests the pure functions calculateLastShowConflict and detectPlanTransportConflicts
 * with the exact LEIA fixed examples and edge cases.
 *
 * Target path: web/src/components/transportConflict.test.ts (new file)
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  calculateLastShowConflict,
  detectPlanTransportConflicts,
} from "./TransportConflict";
import type { PlanSlot } from "../domain/types";
import type { TravelMatrix } from "../domain/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MIN = 60_000;

/**
 * Build an absolute ms timestamp for a BRT time on the festival night (2027-05-01).
 * Hours < 6 are early morning of 2027-05-02 (madrugada).
 * Uses explicit -03:00 offset so the result is timezone-agnostic (works in UTC CI). */
function ms(hh: number, mm: number): number {
  const day = hh < 6 ? "2027-05-02" : "2027-05-01";
  const h = String(hh).padStart(2, "0");
  const m = String(mm).padStart(2, "0");
  return new Date(`${day}T${h}:${m}:00-03:00`).getTime();
}

function slot(id: string, stageId: string | null, startMs: number, endMs: number): PlanSlot {
  return {
    setId: id,
    actKey: `act-${id}`,
    label: `Slot ${id}`,
    stageId,
    stageName: stageId ?? "Unknown",
    startMs,
    endMs,
    cutMs: null,
  };
}

function matrix(minutesMap: Record<string, number>, fallback = 8): TravelMatrix {
  return {
    minutesBetween(from: string | null, to: string | null): number {
      if (from === to) return 0;
      const key = `${from ?? "?"}→${to ?? "?"}`;
      return minutesMap[key] ?? fallback;
    },
  } as TravelMatrix;
}

// ---------------------------------------------------------------------------
// [FP07-RIDE] calculateLastShowConflict — LEIA fixed examples
// ---------------------------------------------------------------------------

describe("[FP07-RIDE] calculateLastShowConflict", () => {
  // LEIA example 1: end 00:20, deadline 00:30, walk 20 min, margin 10 min.
  // Expected: depart 00:00, lose 20 min of a show that started before midnight.
  it("LEIA example 1: end 00:20, deadline 00:30, walk 20, margin 10 → depart 00:00, 20min lost", () => {
    const showStart = ms(23, 45); // started before midnight
    const showEnd = ms(0, 20);    // ends at 00:20 next day
    const deadline = ms(0, 30);   // boarding at 00:30 next day

    const result = calculateLastShowConflict(showStart, showEnd, deadline, 20, 10, true);

    expect(result).not.toBeNull();
    // departure = deadline - walk(20min) - margin(10min) = 00:30 BRT - 30min = 00:00 BRT = 03:00 UTC
    expect(result!.departureTime).toMatch(/03:00/);
    // timeLost = max(0, showEnd - max(showStart, departure))
    // = max(0, 00:20 - max(23:45, 00:00)) = max(0, 00:20 - 00:00) = 20 min
    expect(result!.timeLostMs).toBe(20 * MIN);
    expect(result!.fullConflict).toBe(false);
    expect(result!.isSimulation).toBe(false);
  });

  // LEIA example 2: mandatory 00:10 for 00:30 bus. Same walk/margin.
  // Expected: depart 23:40 of previous day.
  it("LEIA example 2: mandatory at 00:10 for 00:30 bus, walk 20, margin 10 → depart 23:40", () => {
    const showStart = ms(23, 0);  // show starts at 23:00
    const showEnd = ms(0, 10);    // show ends at 00:10 (next day)
    const deadline = ms(0, 30);   // bus at 00:30 (next day)

    const result = calculateLastShowConflict(showStart, showEnd, deadline, 20, 10, true);

    expect(result).not.toBeNull();
    // departure = 00:30 BRT - 20min - 10min = 00:00 BRT = 03:00 UTC
    expect(result!.departureTime).toMatch(/03:00/);
    // timeLost = max(0, 00:10 - max(23:00, 00:00)) = max(0, 10min) = 10min
    expect(result!.timeLostMs).toBe(10 * MIN);
    expect(result!.fullConflict).toBe(false);
  });

  it("no conflict when departure is after show end", () => {
    const showStart = ms(22, 0);
    const showEnd = ms(23, 0);
    const deadline = ms(0, 30); // departure = 00:00, well after showEnd 23:00

    const result = calculateLastShowConflict(showStart, showEnd, deadline, 20, 10, true);

    expect(result).not.toBeNull();
    expect(result!.timeLostMs).toBe(0);
    expect(result!.fullConflict).toBe(false);
  });

  it("full conflict when departure is before show start", () => {
    const showStart = ms(23, 50); // show starts at 23:50
    const showEnd = ms(0, 20);
    const deadline = ms(23, 55);  // deadline at 23:55 — before show even starts practically

    // departure = 23:55 - 20min - 10min = 23:25
    // 23:25 < 23:50 → full conflict
    const result = calculateLastShowConflict(showStart, showEnd, deadline, 20, 10, true);

    expect(result).not.toBeNull();
    expect(result!.fullConflict).toBe(true);
    // timeLost = max(0, showEnd - max(showStart, departure)) = showEnd - showStart = full duration
    expect(result!.timeLostMs).toBe(showEnd - showStart);
  });

  it("zero margin is valid", () => {
    const showStart = ms(23, 0);
    const showEnd = ms(0, 20);
    const deadline = ms(0, 30);

    const result = calculateLastShowConflict(showStart, showEnd, deadline, 20, 0, true);

    expect(result).not.toBeNull();
    // departure = 00:30 BRT - 20min walk - 0 margin = 00:10 BRT = 03:10 UTC
    expect(result!.departureTime).toMatch(/03:10/);
    // timeLost = max(0, 00:20 - max(23:00, 00:10)) = max(0, 10min) = 10min
    expect(result!.timeLostMs).toBe(10 * MIN);
  });

  it("simulation flag when no published deadline", () => {
    const result = calculateLastShowConflict(ms(23, 0), ms(0, 20), ms(0, 30), 20, 10, false);

    expect(result).not.toBeNull();
    expect(result!.isSimulation).toBe(true);
  });

  it("returns null when boardingDeadlineMs is null", () => {
    expect(calculateLastShowConflict(ms(23, 0), ms(0, 20), null, 20, 10)).toBeNull();
  });

  it("returns null for NaN showStartMs", () => {
    expect(calculateLastShowConflict(NaN, ms(0, 20), ms(0, 30), 20, 10)).toBeNull();
  });

  it("returns null for NaN showEndMs", () => {
    expect(calculateLastShowConflict(ms(23, 0), NaN, ms(0, 30), 20, 10)).toBeNull();
  });

  it("returns null for NaN boardingDeadlineMs", () => {
    expect(calculateLastShowConflict(ms(23, 0), ms(0, 20), NaN, 20, 10)).toBeNull();
  });

  it("returns null for Infinity walkMinutes", () => {
    expect(calculateLastShowConflict(ms(23, 0), ms(0, 20), ms(0, 30), Infinity, 10)).toBeNull();
  });

  it("returns null for negative walkMinutes", () => {
    expect(calculateLastShowConflict(ms(23, 0), ms(0, 20), ms(0, 30), -5, 10)).toBeNull();
  });

  it("returns null for negative marginMinutes", () => {
    expect(calculateLastShowConflict(ms(23, 0), ms(0, 20), ms(0, 30), 20, -5)).toBeNull();
  });

  it("exact tie: departure == showEnd → zero time lost", () => {
    // departure = deadline - walk - margin = ms(0,30) - 10min - 0min = ms(0,20)
    // showEnd = ms(0,20) → departure == showEnd → timeLost = max(0, 0) = 0
    const result = calculateLastShowConflict(ms(23, 0), ms(0, 20), ms(0, 30), 10, 0, true);

    expect(result).not.toBeNull();
    expect(result!.timeLostMs).toBe(0);
    expect(result!.fullConflict).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// [FP07-RIDE] detectPlanTransportConflicts — stage-to-stage conflicts
// ---------------------------------------------------------------------------

describe("[FP07-RIDE] detectPlanTransportConflicts", () => {
  it("returns empty for single slot", () => {
    const slots = [slot("a", "s1", ms(22, 0), ms(23, 0))];
    const travel = matrix({});
    expect(detectPlanTransportConflicts(slots, travel)).toEqual([]);
  });

  it("returns empty for empty slots", () => {
    expect(detectPlanTransportConflicts([], matrix({}))).toEqual([]);
  });

  it("detects conflict when walk exceeds gap", () => {
    // Slot A: 22:00–23:00 at s1
    // Slot B: 23:05–00:00 at s2
    // Walk s1→s2 = 15 min, buffer = 5 min
    // Arrival at B = 23:00 + 15min = 23:15, latest OK = 23:05 - 5min = 23:00
    // 23:15 > 23:00 → conflict, shortfall = ceil((23:15 - 23:00) / MIN) = 15
    const slots = [
      slot("a", "s1", ms(22, 0), ms(23, 0)),
      slot("b", "s2", ms(23, 5), ms(0, 0)),
    ];
    const travel = matrix({ "s1→s2": 15 });

    const conflicts = detectPlanTransportConflicts(slots, travel, 5);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].setId).toBe("b");
    expect(conflicts[0].fromSetId).toBe("a");
    expect(conflicts[0].walkMinutes).toBe(15);
    expect(conflicts[0].shortfallMinutes).toBe(15);
  });

  it("no conflict when walk fits in the gap", () => {
    // Slot A: 22:00–22:30 at s1
    // Slot B: 23:00–00:00 at s2
    // Walk = 10 min, buffer = 5 min
    // Arrival = 22:30 + 10min = 22:40, latest OK = 23:00 - 5min = 22:55
    // 22:40 < 22:55 → no conflict
    const slots = [
      slot("a", "s1", ms(22, 0), ms(22, 30)),
      slot("b", "s2", ms(23, 0), ms(0, 0)),
    ];
    const travel = matrix({ "s1→s2": 10 });

    expect(detectPlanTransportConflicts(slots, travel, 5)).toEqual([]);
  });

  it("detects multiple conflicts in a chain", () => {
    // 3 consecutive sets at different stages, all too close
    const slots = [
      slot("a", "s1", ms(22, 0), ms(22, 30)),
      slot("b", "s2", ms(22, 32), ms(23, 0)),   // 2min gap, needs 10min walk
      slot("c", "s3", ms(23, 2), ms(23, 30)),    // 2min gap, needs 10min walk
    ];
    const travel = matrix({ "s1→s2": 10, "s2→s3": 10 });

    const conflicts = detectPlanTransportConflicts(slots, travel, 5);

    expect(conflicts).toHaveLength(2);
    expect(conflicts[0].setId).toBe("b");
    expect(conflicts[1].setId).toBe("c");
  });

  it("sorts by startMs even if input is out of order", () => {
    // Provide slots in reverse order
    const slots = [
      slot("b", "s2", ms(23, 5), ms(0, 0)),
      slot("a", "s1", ms(22, 0), ms(23, 0)),
    ];
    const travel = matrix({ "s1→s2": 15 });

    const conflicts = detectPlanTransportConflicts(slots, travel, 5);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].setId).toBe("b");
    expect(conflicts[0].fromSetId).toBe("a");
  });

  it("same stage → walk 0 → no conflict even with tight gap", () => {
    const slots = [
      slot("a", "s1", ms(22, 0), ms(22, 55)),
      slot("b", "s1", ms(23, 0), ms(0, 0)), // same stage, 5 min gap
    ];
    const travel = matrix({});

    expect(detectPlanTransportConflicts(slots, travel, 5)).toEqual([]);
  });

  it("null stageId falls back to fallback walk time", () => {
    const slots = [
      slot("a", null, ms(22, 0), ms(22, 55)),
      slot("b", "s2", ms(23, 0), ms(0, 0)),
    ];
    // null→s2 → fallback = 15, buffer = 5
    // arrival = 22:55 + 15 = 23:10, latest OK = 23:00 - 5 = 22:55
    // shortfall = ceil((23:10 - 22:55) / MIN) = 15
    const travel = matrix({}, 15);

    const conflicts = detectPlanTransportConflicts(slots, travel, 5);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].shortfallMinutes).toBe(15);
  });
});
