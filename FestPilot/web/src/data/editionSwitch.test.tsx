/**
 * [FP02-SWITCH] Edition switching integration tests.
 *
 * Tests the full switch flow: companion store + lineup cache + onboarding state
 * consistency when switching between editions.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { cleanup, renderHook, act } from "@testing-library/react";
import {
  COMPANION_KEY,
  EMPTY_COMPANION,
  loadCompanionStore,
  saveCompanionStore,
  switchEdition,
  selectFestival,
  isEditionConfigured,
  useEditionProgress,
  setMusicState,
  setChoices,
  progressOf,
  __resetStorageError,
} from "./companionStore";
import { EMPTY_STORE, saveStore, loadStore, STORE_KEY, type StoreShape } from "./localStore";
import type { OnboardingState } from "./localStore";
import { __resetLineupCache, cacheKeyOf } from "./lineupCache";

const TML_ID = "tml-uuid-001";
const RIR_ID = "rir-uuid-002";

const TML_ONBOARDING: OnboardingState = {
  festivalId: TML_ID,
  weekendIds: ["w1"],
  dayKeys: ["2026-07-18"],
  completed: true,
};

const RIR_ONBOARDING: OnboardingState = {
  festivalId: RIR_ID,
  weekendIds: ["w2"],
  dayKeys: ["2026-09-20"],
  completed: true,
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  __resetStorageError();
  __resetLineupCache();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// [FP02-SWITCH] Edition switch preserves per-edition state
// ---------------------------------------------------------------------------

describe("[FP02-SWITCH] edition switch preserves per-edition state", () => {
  it("switching A→B→A restores A's choices, music state, and articles", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    store = setChoices(store, TML_ID, TML_ONBOARDING);
    saveCompanionStore(store);

    // Switch to B.
    store = switchEdition(store, RIR_ID);
    store = setMusicState(store, RIR_ID, "inProgress");
    store = setChoices(store, RIR_ID, RIR_ONBOARDING);
    saveCompanionStore(store);

    // Switch back to A.
    store = switchEdition(store, TML_ID);
    const p = progressOf(store, TML_ID);
    expect(p.music).toBe("completed");
    expect(p.choices?.festivalId).toBe(TML_ID);
    expect(p.choices?.dayKeys).toEqual(["2026-07-18"]);
  });

  it("switching does NOT leak B's dayKeys into A", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setChoices(store, TML_ID, TML_ONBOARDING);
    store = switchEdition(store, RIR_ID);
    store = setChoices(store, RIR_ID, RIR_ONBOARDING);
    store = switchEdition(store, TML_ID);

    expect(progressOf(store, TML_ID).choices?.dayKeys).toEqual(["2026-07-18"]);
    expect(progressOf(store, RIR_ID).choices?.dayKeys).toEqual(["2026-09-20"]);
  });
});

// ---------------------------------------------------------------------------
// [FP02-SWITCH] Lineup cache keys are edition-scoped
// ---------------------------------------------------------------------------

describe("[FP02-SWITCH] lineup cache keys are edition-scoped", () => {
  it("same weekend+day for different festivals produce different cache keys", () => {
    const keyA = cacheKeyOf({ festivalId: TML_ID, weekend: "w1", day: "fri" });
    const keyB = cacheKeyOf({ festivalId: RIR_ID, weekend: "w1", day: "fri" });
    expect(keyA).not.toBe(keyB);
  });

  it("null festivalId produces idle key regardless of weekend/day", () => {
    const idle = cacheKeyOf({ festivalId: null, weekend: "w1", day: "fri" });
    expect(idle).toBe("__idle__");
  });
});

// ---------------------------------------------------------------------------
// [FP02-SWITCH] Companion + V1 store coexistence
// ---------------------------------------------------------------------------

describe("[FP02-SWITCH] companion and v1 store coexistence", () => {
  it("v1 store remains readable and intact after companion writes", () => {
    // Seed v1 with profile and favorites.
    const v1: StoreShape = {
      ...EMPTY_STORE,
      profile: { name: "Julio" },
      onboarding: TML_ONBOARDING,
      favorites: { [TML_ID]: ["act-a", "act-b"] },
    };
    saveStore(v1);

    // Write to companion store.
    let companion = switchEdition(EMPTY_COMPANION, TML_ID);
    companion = setMusicState(companion, TML_ID, "completed");
    saveCompanionStore(companion);

    // V1 is still intact.
    const v1After = loadStore();
    expect(v1After.profile?.name).toBe("Julio");
    expect(v1After.favorites[TML_ID]).toEqual(["act-a", "act-b"]);
    expect(v1After.onboarding).toEqual(TML_ONBOARDING);
  });

  it("deleting companion store does NOT affect v1", () => {
    saveStore({ ...EMPTY_STORE, profile: { name: "Julio" } });
    saveCompanionStore(switchEdition(EMPTY_COMPANION, TML_ID));
    localStorage.removeItem(COMPANION_KEY);

    const v1 = loadStore();
    expect(v1.profile?.name).toBe("Julio");
  });

  it("v1 favorites keyed by festivalId are distinct per edition", () => {
    // Both editions can have favorites in v1 without collision.
    let v1 = { ...EMPTY_STORE };
    v1 = { ...v1, favorites: { [TML_ID]: ["act-a"], [RIR_ID]: ["act-x", "act-y"] } };
    saveStore(v1);

    const loaded = loadStore();
    expect(loaded.favorites[TML_ID]).toEqual(["act-a"]);
    expect(loaded.favorites[RIR_ID]).toEqual(["act-x", "act-y"]);
  });
});

// ---------------------------------------------------------------------------
// [FP02-SWITCH] Migration is repeatable and additive
// ---------------------------------------------------------------------------

describe("[FP02-SWITCH] migration repeatability", () => {
  it("auto-migration on first load is idempotent", () => {
    saveStore({ ...EMPTY_STORE, onboarding: TML_ONBOARDING });

    const first = loadCompanionStore();
    const second = loadCompanionStore();
    expect(first).toEqual(second);
    expect(progressOf(first, TML_ID).music).toBe("completed");
  });

  it("v1 is never deleted after migration", () => {
    saveStore({ ...EMPTY_STORE, onboarding: TML_ONBOARDING, profile: { name: "Julio" } });
    loadCompanionStore(); // triggers migration

    const v1 = localStorage.getItem(STORE_KEY);
    expect(v1).toBeTruthy();
    expect(loadStore().profile?.name).toBe("Julio");
  });
});

// ---------------------------------------------------------------------------
// [FP02-SWITCH] Edition switch with onboarding-gated access
// ---------------------------------------------------------------------------

describe("[FP02-SWITCH] onboarding-gated access after switch", () => {
  it("completed onboarding for A does not grant completed status for B", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    store = switchEdition(store, RIR_ID);

    expect(progressOf(store, TML_ID).music).toBe("completed");
    expect(progressOf(store, RIR_ID).music).toBe("notStarted");
  });
});

describe("explicit festival selection transaction", () => {
  it("switches BR → BE unconfigured → BR configured, preserving choices, favorites and slug", () => {
    saveStore({ ...EMPTY_STORE, onboarding: TML_ONBOARDING, favorites: { [TML_ID]: ["br-fav"], [RIR_ID]: ["be-fav"] } });
    saveCompanionStore(switchEdition(EMPTY_COMPANION, TML_ID));
    const before = selectFestival(RIR_ID, "belgium");
    expect(before?.configured).toBe(false);
    expect(loadCompanionStore().activeEditionKey).toBe(RIR_ID);
    expect(loadStore().onboarding).toEqual({ festivalId: RIR_ID, weekendIds: [], dayKeys: [], completed: false });
    expect(localStorage.getItem("fp.festival.slug")).toBe("belgium");
    expect(isEditionConfigured(loadCompanionStore(), RIR_ID)).toBe(false);
    saveStore({ ...loadStore(), onboarding: RIR_ONBOARDING });
    const back = selectFestival(TML_ID, "brasil");
    expect(back?.configured).toBe(true);
    expect(loadStore().onboarding).toEqual(TML_ONBOARDING);
    expect(loadStore().favorites).toEqual({ [TML_ID]: ["br-fav"], [RIR_ID]: ["be-fav"] });
    const again = selectFestival(RIR_ID, "belgium");
    expect(again?.configured).toBe(true);
    expect(loadStore().onboarding).toEqual(RIR_ONBOARDING);
  });
  it("does not treat an empty companion record as configured", () => {
    const store = switchEdition(EMPTY_COMPANION, RIR_ID);
    expect(isEditionConfigured(store, RIR_ID)).toBe(false);
  });
  it("does not restore choices belonging to another edition", () => {
    const store = setChoices(switchEdition(EMPTY_COMPANION, RIR_ID), RIR_ID, TML_ONBOARDING);
    saveCompanionStore(store);
    const selection = selectFestival(RIR_ID, "belgium");
    expect(selection?.choices).toEqual({ festivalId: RIR_ID, weekendIds: [], dayKeys: [], completed: false });
  });
});

describe("journey progress reactivity", () => {
  it("refreshes only-position changes without recreating mutators or leaking editions", () => {
    const { result } = renderHook(() => useEditionProgress("guide:br"));
    const setPosition = result.current.setPosition;
    act(() => setPosition({ chapterId: "dreamville", scrollY: 250 }));
    expect(result.current.progress.journeyPosition).toEqual({ chapterId: "dreamville", scrollY: 250 });
    expect(result.current.setPosition).toBe(setPosition);
    const other = renderHook(() => useEditionProgress("guide:be"));
    expect(other.result.current.progress.journeyPosition).toBeUndefined();
  });
});
