/**
 * [FP07-TZ] Timezone math — REAL imports from domain/timezoneUtils.
 *
 * Tests the extracted production functions directly.
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import { getTzOffsetMinutes, nextDay, timeToMs } from "./timezoneUtils";

const MIN = 60_000;

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 1 — BRT vs CEST 5-hour gap (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-TZ] BRT vs CEST: same HH:MM → different UTC (REAL import)", () => {
  const REF_SUMMER = "2026-07-18";

  it("00:30 BRT vs 00:30 CEST → 5-hour difference", () => {
    const brt = timeToMs("00:30", REF_SUMMER, "America/Sao_Paulo");
    const cest = timeToMs("00:30", REF_SUMMER, "Europe/Brussels");
    expect(brt).not.toBeNull();
    expect(cest).not.toBeNull();
    expect(Math.abs(brt! - cest!)).toBe(5 * 60 * MIN);
  });

  it("Belgium departure: 00:30 CEST - 30min = 22:00 UTC", () => {
    const deadline = timeToMs("00:30", REF_SUMMER, "Europe/Brussels");
    const dep = deadline! - 20 * MIN - 10 * MIN;
    const d = new Date(dep);
    expect(d.getUTCHours()).toBe(22);
    expect(d.getUTCMinutes()).toBe(0);
  });

  it("Brasil departure: 00:30 BRT - 30min = 03:00 UTC", () => {
    const deadline = timeToMs("00:30", REF_SUMMER, "America/Sao_Paulo");
    const dep = deadline! - 20 * MIN - 10 * MIN;
    const d = new Date(dep);
    expect(d.getUTCHours()).toBe(3);
    expect(d.getUTCMinutes()).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 2 — DST CEST/CET (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-TZ] DST: CEST/CET transition (REAL import)", () => {
  it("summer (July): +120 (CEST = UTC+2)", () => {
    expect(getTzOffsetMinutes("Europe/Brussels", new Date("2026-07-18T12:00:00Z"))).toBe(120);
  });

  it("winter (January): +60 (CET = UTC+1)", () => {
    expect(getTzOffsetMinutes("Europe/Brussels", new Date("2027-01-15T12:00:00Z"))).toBe(60);
  });

  it("Brasil: -180 (BRT) year-round (no DST since 2019)", () => {
    expect(getTzOffsetMinutes("America/Sao_Paulo", new Date("2027-01-15T12:00:00Z"))).toBe(-180);
    expect(getTzOffsetMinutes("America/Sao_Paulo", new Date("2027-07-15T12:00:00Z"))).toBe(-180);
  });

  it("Belgium winter: 00:30 CET = 23:30 UTC", () => {
    const ms = timeToMs("00:30", "2027-01-15", "Europe/Brussels");
    const d = new Date(ms!);
    expect(d.getUTCHours()).toBe(23);
    expect(d.getUTCMinutes()).toBe(30);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 3 — Device timezone independence (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-TZ] device timezone independence (REAL import)", () => {
  it("BRT 23:45 → deterministic UTC", () => {
    const ms = timeToMs("23:45", "2027-05-01", "America/Sao_Paulo");
    const d = new Date(ms!);
    expect(d.getUTCDate()).toBe(2);
    expect(d.getUTCHours()).toBe(2);
    expect(d.getUTCMinutes()).toBe(45);
  });

  it("CEST 23:45 → deterministic UTC", () => {
    const ms = timeToMs("23:45", "2026-07-18", "Europe/Brussels");
    const d = new Date(ms!);
    expect(d.getUTCDate()).toBe(18);
    expect(d.getUTCHours()).toBe(21);
    expect(d.getUTCMinutes()).toBe(45);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 4 — Overnight/madrugada (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-TZ] overnight/madrugada (REAL import)", () => {
  const REF = "2027-05-01";

  it("BRT 02:00 → next day 05:00 UTC", () => {
    const ms = timeToMs("02:00", REF, "America/Sao_Paulo");
    const d = new Date(ms!);
    expect(d.getUTCDate()).toBe(2);
    expect(d.getUTCHours()).toBe(5);
  });

  it("CEST 02:00 → next day 00:00 UTC", () => {
    const ms = timeToMs("02:00", REF, "Europe/Brussels");
    const d = new Date(ms!);
    expect(d.getUTCDate()).toBe(2);
    expect(d.getUTCHours()).toBe(0);
  });

  it("05:59 rolls to next day; 06:00 stays on same day", () => {
    const d559 = new Date(timeToMs("05:59", REF, "America/Sao_Paulo")!);
    const d600 = new Date(timeToMs("06:00", REF, "America/Sao_Paulo")!);
    expect(d559.getUTCDate()).toBe(2);
    expect(d600.getUTCDate()).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECTION 5 — nextDay utility (REAL import)
// ═══════════════════════════════════════════════════════════════════════════

describe("[FP07-TZ] nextDay utility (REAL import)", () => {
  it("advances by exactly 1 day", () => {
    expect(nextDay("2027-05-01")).toBe("2027-05-02");
  });

  it("handles month boundary", () => {
    expect(nextDay("2027-01-31")).toBe("2027-02-01");
  });

  it("handles year boundary", () => {
    expect(nextDay("2027-12-31")).toBe("2028-01-01");
  });
});
