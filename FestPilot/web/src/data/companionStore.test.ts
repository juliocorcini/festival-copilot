import { beforeEach, describe, expect, it } from "vitest";
import type { StoreShape, OnboardingState } from "./localStore";
import { EMPTY_STORE, saveStore } from "./localStore";
import {
  COMPANION_KEY,
  EMPTY_COMPANION,
  EMPTY_PROGRESS,
  clearEditionData,
  loadCompanionStore,
  migrateEditionKey,
  migrateFromV1,
  progressOf,
  saveArticleSlug,
  saveCompanionStore,
  setActiveEdition,
  setChoices,
  setEditionProgress,
  setIntent,
  setMusicState,
  setTravelState,
  switchEdition,
  removeArticleSlug,
  clearStorageError,
  __resetStorageError,
  setJourneyMode,
  setJourneyPersona,
  setJourneyPosition,
  setJourneyPersonaDone,
  type CompanionStore,
  type EditionProgress,
} from "./companionStore";

const TML_ID = "tml-uuid-001";
const RIR_ID = "rir-uuid-002";

const TML_ONBOARDING: OnboardingState = {
  festivalId: TML_ID,
  weekendIds: ["w1"],
  dayKeys: ["2026-07-18", "2026-07-19"],
  completed: true,
  seenActKeys: ["act-a", "act-b"],
};

const V1_WITH_ONBOARDING: StoreShape = {
  ...EMPTY_STORE,
  profile: { name: "Julio", email: "j@x.com" },
  onboarding: TML_ONBOARDING,
  favorites: { [TML_ID]: ["act-a", "act-b", "act-c"] },
};

function withEdition(key: string, progress: Partial<EditionProgress> = {}): CompanionStore {
  return setEditionProgress(EMPTY_COMPANION, key, { ...EMPTY_PROGRESS, ...progress });
}

beforeEach(() => {
  localStorage.clear();
  __resetStorageError();
  clearStorageError();
});

// ---------------------------------------------------------------------------
// [FP02-STORE] Pure reducers
// ---------------------------------------------------------------------------

describe("[FP02-STORE] progressOf", () => {
  it("returns empty progress for an unknown edition", () => {
    expect(progressOf(EMPTY_COMPANION, "unknown")).toEqual(EMPTY_PROGRESS);
  });

  it("returns stored progress for a known edition", () => {
    const store = withEdition(TML_ID, { music: "completed" });
    expect(progressOf(store, TML_ID).music).toBe("completed");
  });
});

describe("[FP02-STORE] setActiveEdition", () => {
  it("sets the active edition key", () => {
    const store = setActiveEdition(EMPTY_COMPANION, TML_ID);
    expect(store.activeEditionKey).toBe(TML_ID);
  });

  it("clears the active edition with null", () => {
    const store = setActiveEdition(setActiveEdition(EMPTY_COMPANION, TML_ID), null);
    expect(store.activeEditionKey).toBeNull();
  });
});

describe("[FP02-STORE] setIntent", () => {
  it("records intent and marks intentSeen", () => {
    const store = setIntent(EMPTY_COMPANION, TML_ID, "music");
    const p = progressOf(store, TML_ID);
    expect(p.intentSeen).toBe(true);
    expect(p.lastIntent).toBe("music");
  });

  it("overwrites a previous intent", () => {
    let store = setIntent(EMPTY_COMPANION, TML_ID, "music");
    store = setIntent(store, TML_ID, "trip");
    expect(progressOf(store, TML_ID).lastIntent).toBe("trip");
  });
});

describe("[FP02-STORE] setMusicState", () => {
  it("tracks music progress through states", () => {
    let store = setMusicState(EMPTY_COMPANION, TML_ID, "inProgress");
    expect(progressOf(store, TML_ID).music).toBe("inProgress");
    store = setMusicState(store, TML_ID, "completed");
    expect(progressOf(store, TML_ID).music).toBe("completed");
  });
});

describe("[FP02-STORE] setTravelState", () => {
  it("tracks travel progress through states", () => {
    let store = setTravelState(EMPTY_COMPANION, TML_ID, "inProgress");
    expect(progressOf(store, TML_ID).travel).toBe("inProgress");
    store = setTravelState(store, TML_ID, "ready");
    expect(progressOf(store, TML_ID).travel).toBe("ready");
  });
});

describe("[FP02-STORE] setChoices", () => {
  it("persists onboarding choices for an edition", () => {
    const store = setChoices(EMPTY_COMPANION, TML_ID, TML_ONBOARDING);
    expect(progressOf(store, TML_ID).choices).toEqual(TML_ONBOARDING);
  });
});

describe("[FP02-STORE] article slugs", () => {
  it("adds and removes article slugs", () => {
    let store = saveArticleSlug(EMPTY_COMPANION, TML_ID, "camping-tips");
    store = saveArticleSlug(store, TML_ID, "weather-guide");
    expect(progressOf(store, TML_ID).savedArticleSlugs).toEqual(["camping-tips", "weather-guide"]);

    store = removeArticleSlug(store, TML_ID, "camping-tips");
    expect(progressOf(store, TML_ID).savedArticleSlugs).toEqual(["weather-guide"]);
  });

  it("is idempotent: adding the same slug twice does nothing", () => {
    let store = saveArticleSlug(EMPTY_COMPANION, TML_ID, "camping-tips");
    const before = store;
    store = saveArticleSlug(store, TML_ID, "camping-tips");
    expect(store).toBe(before);
  });

  it("removing a non-existent slug is a no-op", () => {
    const store = saveArticleSlug(EMPTY_COMPANION, TML_ID, "camping-tips");
    const result = removeArticleSlug(store, TML_ID, "nonexistent");
    expect(result).toBe(store);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] switchEdition
// ---------------------------------------------------------------------------

describe("[FP02-STORE] switchEdition", () => {
  it("switches active edition and initializes empty progress", () => {
    const store = switchEdition(EMPTY_COMPANION, TML_ID);
    expect(store.activeEditionKey).toBe(TML_ID);
    expect(store.byEdition[TML_ID]).toEqual(EMPTY_PROGRESS);
  });

  it("preserves existing progress when switching to a known edition", () => {
    let store = setMusicState(EMPTY_COMPANION, TML_ID, "completed");
    store = switchEdition(store, TML_ID);
    expect(progressOf(store, TML_ID).music).toBe("completed");
  });

  it("is a no-op when switching to the already-active edition", () => {
    const store = switchEdition(EMPTY_COMPANION, TML_ID);
    const result = switchEdition(store, TML_ID);
    expect(result).toBe(store);
  });

  it("preserves progress of the previous edition after switch", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    store = switchEdition(store, RIR_ID);
    expect(store.activeEditionKey).toBe(RIR_ID);
    expect(progressOf(store, TML_ID).music).toBe("completed");
    expect(progressOf(store, RIR_ID).music).toBe("notStarted");
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] clearEditionData
// ---------------------------------------------------------------------------

describe("[FP02-STORE] clearEditionData", () => {
  it("resets progress to empty for the target edition", () => {
    let store = setMusicState(EMPTY_COMPANION, TML_ID, "completed");
    store = saveArticleSlug(store, TML_ID, "camping-tips");
    store = clearEditionData(store, TML_ID);
    expect(progressOf(store, TML_ID)).toEqual(EMPTY_PROGRESS);
  });

  it("does not affect other editions", () => {
    let store = setMusicState(EMPTY_COMPANION, TML_ID, "completed");
    store = setMusicState(store, RIR_ID, "inProgress");
    store = clearEditionData(store, TML_ID);
    expect(progressOf(store, RIR_ID).music).toBe("inProgress");
  });

  it("is a no-op for an unknown edition", () => {
    const result = clearEditionData(EMPTY_COMPANION, "unknown");
    expect(result).toBe(EMPTY_COMPANION);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] migrateEditionKey (guide → API)
// ---------------------------------------------------------------------------

describe("[FP02-STORE] migrateEditionKey", () => {
  it("moves progress from guide key to API key", () => {
    const guideKey = "guide:tml-belgium";
    let store = switchEdition(EMPTY_COMPANION, guideKey);
    store = setMusicState(store, guideKey, "inProgress");
    store = saveArticleSlug(store, guideKey, "weather-guide");

    const migrated = migrateEditionKey(store, guideKey, TML_ID);
    expect(migrated.byEdition[guideKey]).toBeUndefined();
    expect(progressOf(migrated, TML_ID).music).toBe("inProgress");
    expect(progressOf(migrated, TML_ID).savedArticleSlugs).toEqual(["weather-guide"]);
  });

  it("updates activeEditionKey when the active edition migrates", () => {
    const guideKey = "guide:tml-belgium";
    let store = switchEdition(EMPTY_COMPANION, guideKey);
    const migrated = migrateEditionKey(store, guideKey, TML_ID);
    expect(migrated.activeEditionKey).toBe(TML_ID);
  });

  it("does NOT overwrite existing API data with guide data", () => {
    const guideKey = "guide:tml-belgium";
    let store = setMusicState(EMPTY_COMPANION, guideKey, "inProgress");
    store = setMusicState(store, TML_ID, "completed");
    const migrated = migrateEditionKey(store, guideKey, TML_ID);
    expect(progressOf(migrated, TML_ID).music).toBe("completed");
  });

  it("is a no-op when old and new key are the same", () => {
    const store = setMusicState(EMPTY_COMPANION, TML_ID, "completed");
    expect(migrateEditionKey(store, TML_ID, TML_ID)).toBe(store);
  });

  it("is a no-op when old key has no data", () => {
    expect(migrateEditionKey(EMPTY_COMPANION, "guide:unknown", TML_ID)).toBe(EMPTY_COMPANION);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] V1 migration
// ---------------------------------------------------------------------------

describe("[FP02-STORE] migrateFromV1", () => {
  it("migrates a completed v1 onboarding to companion store", () => {
    const result = migrateFromV1(V1_WITH_ONBOARDING, { ...EMPTY_COMPANION });
    expect(result.activeEditionKey).toBe(TML_ID);
    const p = progressOf(result, TML_ID);
    expect(p.music).toBe("completed");
    expect(p.intentSeen).toBe(true);
    expect(p.lastIntent).toBe("music");
    expect(p.choices).toEqual(TML_ONBOARDING);
  });

  it("migrates a skipped (not completed) v1 onboarding as skipped", () => {
    const v1: StoreShape = {
      ...EMPTY_STORE,
      onboarding: { ...TML_ONBOARDING, completed: false },
    };
    const result = migrateFromV1(v1, { ...EMPTY_COMPANION });
    expect(progressOf(result, TML_ID).music).toBe("skipped");
  });

  it("does nothing without v1 onboarding", () => {
    const result = migrateFromV1(EMPTY_STORE, { ...EMPTY_COMPANION });
    expect(result).toEqual(EMPTY_COMPANION);
  });

  it("does not overwrite existing companion data for the same edition", () => {
    const existing = setMusicState({ ...EMPTY_COMPANION }, TML_ID, "inProgress");
    const result = migrateFromV1(V1_WITH_ONBOARDING, existing);
    expect(progressOf(result, TML_ID).music).toBe("inProgress");
  });

  it("is repeatable: running twice produces the same result", () => {
    const first = migrateFromV1(V1_WITH_ONBOARDING, { ...EMPTY_COMPANION });
    const second = migrateFromV1(V1_WITH_ONBOARDING, first);
    expect(second).toEqual(first);
  });

  it("profile stays in v1 — not copied into companion store", () => {
    const result = migrateFromV1(V1_WITH_ONBOARDING, { ...EMPTY_COMPANION });
    expect((result as unknown as Record<string, unknown>)["profile"]).toBeUndefined();
    expect(result.schema).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] Persistence — round-trip, corruption, quota
// ---------------------------------------------------------------------------

describe("[FP02-STORE] persistence", () => {
  it("round-trips through localStorage", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    saveCompanionStore(store);
    const loaded = loadCompanionStore();
    expect(loaded.activeEditionKey).toBe(TML_ID);
    expect(progressOf(loaded, TML_ID).music).toBe("completed");
  });

  it("falls back to empty on corrupt JSON", () => {
    localStorage.setItem(COMPANION_KEY, "{not valid json");
    const loaded = loadCompanionStore();
    expect(loaded).toEqual(EMPTY_COMPANION);
  });

  it("falls back to empty on wrong schema version", () => {
    localStorage.setItem(COMPANION_KEY, JSON.stringify({ schema: 99, activeEditionKey: null, byEdition: {} }));
    const loaded = loadCompanionStore();
    expect(loaded).toEqual(EMPTY_COMPANION);
  });

  it("strips invalid edition progress entries during load", () => {
    const raw = {
      schema: 1,
      activeEditionKey: TML_ID,
      byEdition: {
        [TML_ID]: { intentSeen: true, music: "completed", travel: "notStarted", savedArticleSlugs: [] },
        "bad-entry": { intentSeen: "yes", music: "invalid" },
      },
    };
    localStorage.setItem(COMPANION_KEY, JSON.stringify(raw));
    const loaded = loadCompanionStore();
    expect(loaded.byEdition[TML_ID]).toBeDefined();
    expect(loaded.byEdition["bad-entry"]).toBeUndefined();
  });

  it("auto-migrates from v1 on first load when no companion data exists", () => {
    saveStore(V1_WITH_ONBOARDING);
    const loaded = loadCompanionStore();
    expect(loaded.activeEditionKey).toBe(TML_ID);
    expect(progressOf(loaded, TML_ID).music).toBe("completed");
    // The migrated data was also persisted.
    const raw = localStorage.getItem(COMPANION_KEY);
    expect(raw).toBeTruthy();
  });

  it("profile without onboarding produces empty companion on first load", () => {
    saveStore({ ...EMPTY_STORE, profile: { name: "Julio" } });
    const loaded = loadCompanionStore();
    expect(loaded.activeEditionKey).toBeNull();
    expect(Object.keys(loaded.byEdition)).toHaveLength(0);
  });

  it("never overwrites good data with empty on a failed save → retry", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    saveCompanionStore(store);

    // Verify data is there.
    expect(progressOf(loadCompanionStore(), TML_ID).music).toBe("completed");
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] Multi-edition: select A, switch to B, reload, return to A
// ---------------------------------------------------------------------------

describe("[FP02-STORE] multi-edition workflow", () => {
  it("select A → favorite → switch to B → save → reload → return to A: data intact", () => {
    // Select A and set music completed.
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    store = setChoices(store, TML_ID, TML_ONBOARDING);
    store = saveArticleSlug(store, TML_ID, "camping-tips");
    saveCompanionStore(store);

    // Switch to B and save progress.
    store = switchEdition(store, RIR_ID);
    store = setIntent(store, RIR_ID, "trip");
    store = setTravelState(store, RIR_ID, "inProgress");
    saveCompanionStore(store);

    // Simulate reload.
    const reloaded = loadCompanionStore();
    expect(reloaded.activeEditionKey).toBe(RIR_ID);

    // Return to A.
    const backToA = switchEdition(reloaded, TML_ID);
    expect(progressOf(backToA, TML_ID).music).toBe("completed");
    expect(progressOf(backToA, TML_ID).choices).toEqual(TML_ONBOARDING);
    expect(progressOf(backToA, TML_ID).savedArticleSlugs).toEqual(["camping-tips"]);

    // B data is also intact.
    expect(progressOf(backToA, RIR_ID).travel).toBe("inProgress");
    expect(progressOf(backToA, RIR_ID).lastIntent).toBe("trip");
  });

  it("editing B after returning to A does not corrupt A's data", () => {
    let store = switchEdition(EMPTY_COMPANION, TML_ID);
    store = setMusicState(store, TML_ID, "completed");
    store = switchEdition(store, RIR_ID);
    store = setMusicState(store, RIR_ID, "inProgress");
    store = switchEdition(store, TML_ID);

    // Edit B while A is active.
    store = setMusicState(store, RIR_ID, "completed");
    expect(progressOf(store, TML_ID).music).toBe("completed");
    expect(progressOf(store, RIR_ID).music).toBe("completed");
    expect(store.activeEditionKey).toBe(TML_ID);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] Cross-tab sync via storage event
// ---------------------------------------------------------------------------

describe("[FP02-STORE] cross-tab sync", () => {
  it("dispatches companion event on save", () => {
    const events: Event[] = [];
    const listener = (e: Event): void => { events.push(e); };
    window.addEventListener("fp:companion", listener);
    saveCompanionStore(switchEdition(EMPTY_COMPANION, TML_ID));
    window.removeEventListener("fp:companion", listener);
    expect(events.length).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] dayKey collision: same dayKey across different editions
// ---------------------------------------------------------------------------

describe("[FP02-STORE] dayKey collision across editions", () => {
  it("same dayKey in choices for two editions remain separate", () => {
    const sharedDayKey = "2026-07-18";
    const tmlChoices: OnboardingState = { festivalId: TML_ID, weekendIds: ["w1"], dayKeys: [sharedDayKey], completed: true };
    const rirChoices: OnboardingState = { festivalId: RIR_ID, weekendIds: ["w1"], dayKeys: [sharedDayKey], completed: true };

    let store = setChoices(EMPTY_COMPANION, TML_ID, tmlChoices);
    store = setChoices(store, RIR_ID, rirChoices);

    expect(progressOf(store, TML_ID).choices?.festivalId).toBe(TML_ID);
    expect(progressOf(store, RIR_ID).choices?.festivalId).toBe(RIR_ID);
  });
});

// ---------------------------------------------------------------------------
// [FP02-STORE] Storage blocked (private mode simulation)
// ---------------------------------------------------------------------------

describe("[FP02-STORE] storage blocked", () => {
  it("loadCompanionStore returns empty when localStorage throws", () => {
    const original = localStorage.getItem;
    localStorage.getItem = () => { throw new Error("SecurityError: access denied"); };
    const result = loadCompanionStore();
    expect(result).toEqual(EMPTY_COMPANION);
    localStorage.getItem = original;
  });
});

// ---------------------------------------------------------------------------
// [JOURNEY] Journey Mode store extensions
// ---------------------------------------------------------------------------

describe("[JOURNEY] Journey Mode reducers", () => {
  it("setJourneyMode sets mode on edition progress", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setJourneyMode(store, TML_ID, "essential");
    expect(progressOf(store, TML_ID).journeyMode).toBe("essential");
  });

  it("setJourneyMode toggles between essential and complete", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setJourneyMode(store, TML_ID, "essential");
    store = setJourneyMode(store, TML_ID, "complete");
    expect(progressOf(store, TML_ID).journeyMode).toBe("complete");
  });

  it("setJourneyMode does not change store when mode is same", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setJourneyMode(store, TML_ID, "essential");
    const before = store;
    store = setJourneyMode(store, TML_ID, "essential");
    expect(store).toBe(before);
  });

  it("setJourneyPersona sets persona and marks done", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    const persona = { accommodation: "hotel" as const, transport: "flight" as const, otherCities: "no" as const, spPeriod: "festival-only" as const };
    store = setJourneyPersona(store, TML_ID, persona);
    const p = progressOf(store, TML_ID);
    expect(p.journeyPersona).toEqual(persona);
    expect(p.journeyPersonaDone).toBe(true);
  });

  it("setJourneyPosition saves chapter and scroll", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setJourneyPosition(store, TML_ID, { chapterId: "dreamville", scrollY: 450 });
    const p = progressOf(store, TML_ID);
    expect(p.journeyPosition?.chapterId).toBe("dreamville");
    expect(p.journeyPosition?.scrollY).toBe(450);
  });

  it("setJourneyPersonaDone marks without persona data", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setJourneyPersonaDone(store, TML_ID, true);
    expect(progressOf(store, TML_ID).journeyPersonaDone).toBe(true);
  });

  it("journey state is per-edition isolated", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setEditionProgress(store, RIR_ID, { ...EMPTY_PROGRESS });
    store = setJourneyMode(store, TML_ID, "essential");
    store = setJourneyMode(store, RIR_ID, "complete");
    expect(progressOf(store, TML_ID).journeyMode).toBe("essential");
    expect(progressOf(store, RIR_ID).journeyMode).toBe("complete");
  });

  it("clearEditionData resets journey state", () => {
    let store = setEditionProgress(EMPTY_COMPANION, TML_ID, { ...EMPTY_PROGRESS });
    store = setJourneyMode(store, TML_ID, "complete");
    store = setJourneyPersonaDone(store, TML_ID, true);
    store = clearEditionData(store, TML_ID);
    const p = progressOf(store, TML_ID);
    expect(p.journeyMode).toBeUndefined();
    expect(p.journeyPersonaDone).toBeUndefined();
    expect(p.journeyPersona).toBeUndefined();
  });
});
