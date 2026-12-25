/**
 * [FP06-PLAN] Checklist logic — unit tests for LEIA Gate 06 P0/P1.
 *
 * Tests:
 * - 11 checklist items (LEIA page 67) initialized correctly
 * - Checklist states: 0/11 (all pending), 8/11, 11/11, all N/A
 * - Division by zero when all items are N/A → 0% (not NaN/Infinity)
 * - Status transitions: pending → done, done → pending (undo), pending → na
 * - Adding a tip twice doesn't duplicate task (from normalizeTrip)
 * - Persistence: checklist survives round-trip through normalizeTrip
 *
 * Target path: web/src/data/checklist.test.ts (new file)
 */

// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  CHECKLIST_TEMPLATE,
  initChecklist,
  checklistProgress,
  normalizeTrip,
  emptyTripData,
  type ChecklistItem,
  type ChecklistStatus,
} from "./useCompanion";

// ---------------------------------------------------------------------------
// [FP06-PLAN] Template integrity — 11 items from LEIA page 67
// ---------------------------------------------------------------------------

describe("[FP06-PLAN] checklist template", () => {
  it("has exactly 11 items", () => {
    expect(CHECKLIST_TEMPLATE).toHaveLength(11);
  });

  it("every item has a unique id", () => {
    const ids = CHECKLIST_TEMPLATE.map((t) => t.id);
    expect(new Set(ids).size).toBe(11);
  });

  it("covers all 3 groups: before-flight, before-itu, after-weekend", () => {
    const groups = new Set(CHECKLIST_TEMPLATE.map((t) => t.group));
    expect(groups).toContain("before-flight");
    expect(groups).toContain("before-itu");
    expect(groups).toContain("after-weekend");
  });

  it("before-flight: 4 items (docs, insurance, tickets, payment)", () => {
    const bf = CHECKLIST_TEMPLATE.filter((t) => t.group === "before-flight");
    expect(bf).toHaveLength(4);
    expect(bf.map((t) => t.id)).toEqual(["docs-connections", "insurance-prescriptions", "tickets-vouchers", "payment-data"]);
  });

  it("before-itu: 4 items (address, tent/room, forecast, personal)", () => {
    const bi = CHECKLIST_TEMPLATE.filter((t) => t.group === "before-itu");
    expect(bi).toHaveLength(4);
    expect(bi.map((t) => t.id)).toEqual(["address-boarding", "tent-or-room", "forecast-rules", "personal-items"]);
  });

  it("after-weekend: 3 items (locker, bracelet, airport)", () => {
    const aw = CHECKLIST_TEMPLATE.filter((t) => t.group === "after-weekend");
    expect(aw).toHaveLength(3);
    expect(aw.map((t) => t.id)).toEqual(["locker-belongings", "bracelet-refund", "airport-bags"]);
  });

  it("every item has EN and PT labels", () => {
    for (const t of CHECKLIST_TEMPLATE) {
      expect(t.labelEn.length).toBeGreaterThan(0);
      expect(t.labelPt.length).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// [FP06-PLAN] initChecklist — all items start as "pending"
// ---------------------------------------------------------------------------

describe("[FP06-PLAN] initChecklist", () => {
  it("produces 11 items all with status pending", () => {
    const items = initChecklist();
    expect(items).toHaveLength(11);
    for (const item of items) {
      expect(item.status).toBe("pending");
    }
  });

  it("produces a fresh copy each time (not shared reference)", () => {
    const a = initChecklist();
    const b = initChecklist();
    expect(a).not.toBe(b);
    a[0].status = "done";
    expect(b[0].status).toBe("pending");
  });
});

// ---------------------------------------------------------------------------
// [FP06-PLAN] checklistProgress — LEIA required states
// ---------------------------------------------------------------------------

describe("[FP06-PLAN] checklistProgress", () => {
  function makeItems(statuses: ChecklistStatus[]): ChecklistItem[] {
    return statuses.map((status, i) => ({
      id: `item-${i}`,
      group: "before-flight" as const,
      labelEn: `Item ${i}`,
      labelPt: `Item ${i}`,
      status,
    }));
  }

  it("0/11: all pending → done=0, total=11, percent=0", () => {
    const items = makeItems(Array(11).fill("pending"));
    const prog = checklistProgress(items);
    expect(prog.done).toBe(0);
    expect(prog.total).toBe(11);
    expect(prog.percent).toBe(0);
  });

  it("8/11: 8 done, 3 pending → done=8, total=11, percent=73", () => {
    const statuses: ChecklistStatus[] = [
      ...Array(8).fill("done"),
      ...Array(3).fill("pending"),
    ];
    const prog = checklistProgress(makeItems(statuses));
    expect(prog.done).toBe(8);
    expect(prog.total).toBe(11);
    expect(prog.percent).toBe(73); // Math.round(8/11*100) = 73
  });

  it("11/11: all done → done=11, total=11, percent=100", () => {
    const items = makeItems(Array(11).fill("done"));
    const prog = checklistProgress(items);
    expect(prog.done).toBe(11);
    expect(prog.total).toBe(11);
    expect(prog.percent).toBe(100);
  });

  it("all N/A: 0 applicable → done=0, total=0, percent=0 (no division by zero)", () => {
    const items = makeItems(Array(11).fill("na"));
    const prog = checklistProgress(items);
    expect(prog.done).toBe(0);
    expect(prog.total).toBe(0);
    expect(prog.percent).toBe(0);
    // Crucially: NOT NaN, NOT Infinity
    expect(Number.isFinite(prog.percent)).toBe(true);
  });

  it("mixed: 3 done, 2 pending, 6 N/A → done=3, total=5, percent=60", () => {
    const statuses: ChecklistStatus[] = [
      "done", "done", "done",
      "pending", "pending",
      "na", "na", "na", "na", "na", "na",
    ];
    const prog = checklistProgress(makeItems(statuses));
    expect(prog.done).toBe(3);
    expect(prog.total).toBe(5);
    expect(prog.percent).toBe(60);
  });

  it("empty list → done=0, total=0, percent=0", () => {
    const prog = checklistProgress([]);
    expect(prog.done).toBe(0);
    expect(prog.total).toBe(0);
    expect(prog.percent).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// [FP06-PLAN] Status transitions (undo, N/A)
// ---------------------------------------------------------------------------

describe("[FP06-PLAN] checklist status transitions", () => {
  it("pending → done: marks item as completed", () => {
    const items = initChecklist();
    items[0].status = "done";
    expect(checklistProgress(items).done).toBe(1);
  });

  it("done → pending (undo): reverts completion", () => {
    const items = initChecklist();
    items[0].status = "done";
    expect(checklistProgress(items).done).toBe(1);
    items[0].status = "pending";
    expect(checklistProgress(items).done).toBe(0);
  });

  it("pending → na: removes from applicable count", () => {
    const items = initChecklist();
    items[0].status = "na";
    const prog = checklistProgress(items);
    expect(prog.total).toBe(10); // 11 - 1 N/A
    expect(prog.done).toBe(0);
  });

  it("na → pending: restores to applicable count", () => {
    const items = initChecklist();
    items[0].status = "na";
    expect(checklistProgress(items).total).toBe(10);
    items[0].status = "pending";
    expect(checklistProgress(items).total).toBe(11);
  });
});

// ---------------------------------------------------------------------------
// [FP06-PLAN] normalizeTrip — persistence and dedup
// ---------------------------------------------------------------------------

describe("[FP06-PLAN] normalizeTrip checklist round-trip", () => {
  const EDITION = "tomorrowland-brasil-2027";

  it("empty raw → returns all 11 items as pending", () => {
    const trip = normalizeTrip(null, EDITION);
    expect(trip.checklist).toHaveLength(11);
    for (const item of trip.checklist) {
      expect(item.status).toBe("pending");
    }
  });

  it("persisted status survives round-trip", () => {
    const original = emptyTripData(EDITION);
    original.checklist[0].status = "done";
    original.checklist[3].status = "na";

    const restored = normalizeTrip(original, EDITION);
    expect(restored.checklist[0].status).toBe("done");
    expect(restored.checklist[3].status).toBe("na");
    expect(restored.checklist[1].status).toBe("pending");
  });

  it("template additions: new item appears even from old save (additive migration)", () => {
    // Simulate an old save with only 10 items (missing the last one)
    const oldChecklist = initChecklist().slice(0, 10);
    const rawTrip = { checklist: oldChecklist };

    const restored = normalizeTrip(rawTrip, EDITION);
    // Should have all 11 items — the missing one restored from template
    expect(restored.checklist).toHaveLength(11);
    expect(restored.checklist[10].id).toBe("airport-bags");
    expect(restored.checklist[10].status).toBe("pending");
  });

  it("corrupted checklist → falls back to fresh 11 items", () => {
    const rawTrip = { checklist: "not an array" };
    const restored = normalizeTrip(rawTrip, EDITION);
    expect(restored.checklist).toHaveLength(11);
    for (const item of restored.checklist) {
      expect(item.status).toBe("pending");
    }
  });

  it("duplicate item id in saved data → no duplication in output", () => {
    // Simulate a save with the same item id appearing twice
    const items = initChecklist();
    items[0].status = "done";
    const duplicated = [...items, { ...items[0] }]; // 12 items, first id duplicated

    const restored = normalizeTrip({ checklist: duplicated }, EDITION);
    expect(restored.checklist).toHaveLength(11); // exactly 11, no dup
    expect(restored.checklist[0].status).toBe("done"); // preserves the status
  });
});
