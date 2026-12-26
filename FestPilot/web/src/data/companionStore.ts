/**
 * Edition-aware companion store (Step 02 — preserve what users already have).
 *
 * Adds a versioned, per-edition progress store alongside the existing fp.store.v1.
 * Profile, favorites and plans stay in fp.store.v1 — this store tracks navigation,
 * intent and travel progress per edition. A single adapter encapsulates read, write
 * and cross-tab notifications with pure reducers.
 *
 * Rules:
 * - Never deletes fp.store.v1 — additive migration only.
 * - An invalid/future schema or quota failure must NEVER overwrite good history.
 * - Signals storage errors in memory only and offers retry.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { OnboardingState } from "./localStore";
import { loadStore as loadV1Store, saveStore as saveV1Store, setOnboarding, type StoreShape } from "./localStore";
import type { EditionKey } from "../domain/edition";
import type { JourneyPersona } from "../domain/journeyPersona";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MusicState = "notStarted" | "inProgress" | "skipped" | "completed";
export type TravelState = "notStarted" | "inProgress" | "ready";
export type EntryIntent = "trip" | "music" | "squad" | "guide";
export type JourneyMode = "essential" | "complete";

export interface JourneyPosition {
  /** Last active chapter ID (e.g. "prep", "dreamville"). */
  chapterId: string;
  /** Approximate scroll offset within the chapter. */
  scrollY: number;
}

export interface EditionProgress {
  intentSeen: boolean;
  lastIntent?: EntryIntent;
  music: MusicState;
  choices?: OnboardingState;
  travel: TravelState;
  trip?: Record<string, unknown>;
  savedArticleSlugs: string[];
  /** Journey Mode — which mode the user last selected. */
  journeyMode?: JourneyMode;
  /** Journey Mode — persona answers for personalization. */
  journeyPersona?: JourneyPersona;
  /** Journey Mode — last position for resume functionality. */
  journeyPosition?: JourneyPosition;
  /** Journey Mode — whether persona panel was completed/skipped. */
  journeyPersonaDone?: boolean;
}

export interface CompanionStore {
  schema: 1;
  activeEditionKey: EditionKey | null;
  byEdition: Record<string, EditionProgress>;
}

/** Storage error state — signaled in memory, never persisted. */
export interface StorageError {
  kind: "quota" | "blocked" | "corrupt" | "unknown";
  message: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const COMPANION_KEY = "fp.companion.v1";
export const COMPANION_EVENT = "fp:companion";
const SCHEMA_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Empty states
// ---------------------------------------------------------------------------

export const EMPTY_COMPANION: CompanionStore = {
  schema: SCHEMA_VERSION,
  activeEditionKey: null,
  byEdition: {},
};

export const EMPTY_PROGRESS: EditionProgress = {
  intentSeen: false,
  music: "notStarted",
  travel: "notStarted",
  savedArticleSlugs: [],
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isValidCompanion(parsed: unknown): parsed is CompanionStore {
  if (!parsed || typeof parsed !== "object") return false;
  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== SCHEMA_VERSION) return false;
  if (typeof obj.byEdition !== "object" || obj.byEdition === null) return false;
  return true;
}

function isValidProgress(p: unknown): p is EditionProgress {
  if (!p || typeof p !== "object") return false;
  const obj = p as Record<string, unknown>;
  if (typeof obj.intentSeen !== "boolean") return false;
  if (!["notStarted", "inProgress", "skipped", "completed"].includes(obj.music as string)) return false;
  if (!["notStarted", "inProgress", "ready"].includes(obj.travel as string)) return false;
  if (!Array.isArray(obj.savedArticleSlugs)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Pure reducers (no DOM)
// ---------------------------------------------------------------------------

export function progressOf(store: CompanionStore, key: EditionKey): EditionProgress {
  return store.byEdition[key] ?? { ...EMPTY_PROGRESS };
}

export function setActiveEdition(store: CompanionStore, key: EditionKey | null): CompanionStore {
  return { ...store, activeEditionKey: key };
}

export function setEditionProgress(store: CompanionStore, key: EditionKey, progress: EditionProgress): CompanionStore {
  return { ...store, byEdition: { ...store.byEdition, [key]: progress } };
}

export function setIntent(store: CompanionStore, key: EditionKey, intent: EntryIntent): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, intentSeen: true, lastIntent: intent });
}

export function setMusicState(store: CompanionStore, key: EditionKey, music: MusicState): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, music });
}

export function setTravelState(store: CompanionStore, key: EditionKey, travel: TravelState): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, travel });
}

export function setChoices(store: CompanionStore, key: EditionKey, choices: OnboardingState): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, choices });
}

export function saveArticleSlug(store: CompanionStore, key: EditionKey, slug: string): CompanionStore {
  const current = progressOf(store, key);
  if (current.savedArticleSlugs.includes(slug)) return store;
  return setEditionProgress(store, key, {
    ...current,
    savedArticleSlugs: [...current.savedArticleSlugs, slug],
  });
}

export function removeArticleSlug(store: CompanionStore, key: EditionKey, slug: string): CompanionStore {
  const current = progressOf(store, key);
  const filtered = current.savedArticleSlugs.filter((s) => s !== slug);
  if (filtered.length === current.savedArticleSlugs.length) return store;
  return setEditionProgress(store, key, { ...current, savedArticleSlugs: filtered });
}

// ---------------------------------------------------------------------------
// Journey Mode reducers
// ---------------------------------------------------------------------------

export function setJourneyMode(store: CompanionStore, key: EditionKey, mode: JourneyMode): CompanionStore {
  const current = progressOf(store, key);
  if (current.journeyMode === mode) return store;
  return setEditionProgress(store, key, { ...current, journeyMode: mode });
}

export function setJourneyPersona(store: CompanionStore, key: EditionKey, persona: JourneyPersona): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, journeyPersona: persona, journeyPersonaDone: true });
}

export function setJourneyPosition(store: CompanionStore, key: EditionKey, position: JourneyPosition): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, journeyPosition: position });
}

export function setJourneyPersonaDone(store: CompanionStore, key: EditionKey, done: boolean): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, { ...current, journeyPersonaDone: done });
}

/**
 * Switch active edition. Saves current progress for the outgoing edition (if any)
 * and activates the new one, initializing empty progress if needed.
 */
export function switchEdition(store: CompanionStore, newKey: EditionKey): CompanionStore {
  if (store.activeEditionKey === newKey) return store;
  let next: CompanionStore = { ...store, activeEditionKey: newKey };
  if (!next.byEdition[newKey]) {
    next = setEditionProgress(next, newKey, { ...EMPTY_PROGRESS });
  }
  return next;
}

/** A visited edition is not necessarily configured (e.g. an abandoned music onboarding). */
export function isEditionConfigured(store: CompanionStore, festivalId: string): boolean {
  const progress = store.byEdition[festivalId];
  if (!progress) return false;
  if (progress.choices?.festivalId === festivalId) return progress.choices.completed;
  // Existing older deployments did not always mirror choices into companion.
  return progress.music === "completed" || (progress.intentSeen && !!progress.lastIntent && progress.lastIntent !== "music");
}

/**
 * One explicit festival selection updates both edition-aware and legacy state.
 * Never replace per-edition favorites/plans: only the onboarding pointer and
 * per-edition choices change. If persistent writes fail, restore the old state.
 */
export function selectFestival(festivalId: string, slug: string): { choices: OnboardingState; configured: boolean } | null {
  if (!festivalId || !slug) return null;
  const before = loadCompanionStore();
  const v1 = loadV1Store();
  const outgoing = v1.onboarding;
  const withOutgoing = outgoing ? setChoices(before, outgoing.festivalId, outgoing) : before;
  const configured = isEditionConfigured(withOutgoing, festivalId);
  const savedChoices = withOutgoing.byEdition[festivalId]?.choices;
  const choices: OnboardingState = savedChoices?.festivalId === festivalId
    ? { ...savedChoices, completed: configured }
    : { festivalId, weekendIds: [], dayKeys: [], completed: configured };
  const next = setChoices(switchEdition(withOutgoing, festivalId), festivalId, choices);
  let oldSlug: string | null;
  try { oldSlug = localStorage.getItem("fp.festival.slug"); } catch { return null; }
  if (!saveCompanionStore(next)) return null;
  try {
    saveV1Store(setOnboarding(v1, choices));
    localStorage.setItem("fp.festival.slug", slug);
    const check = loadV1Store().onboarding;
    if (!check || check.festivalId !== festivalId || check.completed !== configured || loadCompanionStore().activeEditionKey !== festivalId) {
      throw new Error("Festival selection did not persist");
    }
    return { choices, configured };
  } catch {
    saveCompanionStore(before);
    saveV1Store(v1);
    try { if (oldSlug === null) localStorage.removeItem("fp.festival.slug"); else localStorage.setItem("fp.festival.slug", oldSlug); } catch { /* blocked storage */ }
    return null;
  }
}

/**
 * Clear all progress data for a specific edition. Does NOT remove it from byEdition —
 * resets to empty progress. If it was the active edition, activeEditionKey stays
 * (the user is still "on" that edition, just with a fresh start).
 */
export function clearEditionData(store: CompanionStore, key: EditionKey): CompanionStore {
  if (!store.byEdition[key]) return store;
  return setEditionProgress(store, key, { ...EMPTY_PROGRESS });
}

/**
 * Associate a guide-only edition with an API edition (guide:slug → festivalId).
 * Moves progress data from the old key to the new key. Keeps the old key as an alias
 * pointer (empty progress with a _migratedTo marker is NOT stored; we just move the data).
 * Returns the store with the data under the new key and the old key removed.
 * If the new key already has data, the guide data is NOT overwritten (API data wins).
 */
export function migrateEditionKey(
  store: CompanionStore,
  oldKey: EditionKey,
  newKey: EditionKey,
): CompanionStore {
  if (oldKey === newKey) return store;
  const oldProgress = store.byEdition[oldKey];
  if (!oldProgress) return store;

  const { [oldKey]: _removed, ...rest } = store.byEdition;
  const newProgress = rest[newKey];

  let next: CompanionStore = {
    ...store,
    byEdition: {
      ...rest,
      [newKey]: newProgress ?? oldProgress,
    },
  };

  if (store.activeEditionKey === oldKey) {
    next = { ...next, activeEditionKey: newKey };
  }

  return next;
}

// ---------------------------------------------------------------------------
// V1 migration
// ---------------------------------------------------------------------------

/**
 * Migrate data from fp.store.v1 (the legacy store) into a CompanionStore.
 * - Reads the legacy onboarding state and maps it to an EditionProgress.
 * - Completed or skipped onboarding → music: "completed" or "skipped".
 * - If legacy doesn't distinguish skip from completion, preserve access (treat as completed).
 * - Profile stays in v1 (single, not per-edition).
 * - Additive: does NOT modify v1, does NOT overwrite existing companion data.
 * - Repeatable: running twice produces the same result.
 */
export function migrateFromV1(v1: StoreShape, existing: CompanionStore): CompanionStore {
  if (!v1.onboarding) return existing;

  const festivalId = v1.onboarding.festivalId;
  if (!festivalId) return existing;

  // Don't overwrite if this edition already has companion data.
  if (existing.byEdition[festivalId]) return existing;

  const musicState: MusicState = v1.onboarding.completed ? "completed" : "skipped";

  const progress: EditionProgress = {
    intentSeen: true,
    lastIntent: "music",
    music: musicState,
    choices: v1.onboarding,
    travel: "notStarted",
    savedArticleSlugs: [],
  };

  let next = setEditionProgress(existing, festivalId, progress);

  // If no active edition yet, activate the migrated one.
  if (!next.activeEditionKey) {
    next = setActiveEdition(next, festivalId);
  }

  return next;
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

let lastStorageError: StorageError | null = null;

export function getStorageError(): StorageError | null {
  return lastStorageError;
}

export function clearStorageError(): void {
  lastStorageError = null;
}

export function loadCompanionStore(): CompanionStore {
  try {
    const raw = localStorage.getItem(COMPANION_KEY);
    if (!raw) {
      // First load: attempt v1 migration.
      const v1 = loadV1Store();
      const migrated = migrateFromV1(v1, { ...EMPTY_COMPANION });
      if (migrated !== EMPTY_COMPANION) {
        saveCompanionStore(migrated);
      }
      return migrated;
    }
    const parsed = JSON.parse(raw);
    if (!isValidCompanion(parsed)) {
      lastStorageError = { kind: "corrupt", message: "Invalid companion store schema" };
      return { ...EMPTY_COMPANION };
    }
    // Validate each edition progress entry.
    const cleaned: Record<string, EditionProgress> = {};
    for (const [key, value] of Object.entries(parsed.byEdition)) {
      if (isValidProgress(value)) {
        cleaned[key] = value as EditionProgress;
      }
    }
    return { ...parsed, byEdition: cleaned };
  } catch (e) {
    lastStorageError = {
      kind: "unknown",
      message: e instanceof Error ? e.message : "Failed to load companion store",
    };
    return { ...EMPTY_COMPANION };
  }
}

export function saveCompanionStore(store: CompanionStore): boolean {
  try {
    localStorage.setItem(COMPANION_KEY, JSON.stringify(store));
    lastStorageError = null;
    window.dispatchEvent(new CustomEvent(COMPANION_EVENT, {}));
    return true;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to save companion store";
    if (message.includes("quota") || message.includes("QuotaExceeded")) {
      lastStorageError = { kind: "quota", message };
    } else {
      lastStorageError = { kind: "blocked", message };
    }
    return false;
  }
}

// ---------------------------------------------------------------------------
// React hooks
// ---------------------------------------------------------------------------

function useCompanionStore(): [CompanionStore, (mutate: (store: CompanionStore) => CompanionStore) => void] {
  const [state, setState] = useState<CompanionStore>(loadCompanionStore);

  useEffect(() => {
    const sync = (): void => setState(loadCompanionStore());
    window.addEventListener(COMPANION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(COMPANION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((mutate: (store: CompanionStore) => CompanionStore) => {
    // Functional update: always read the latest from storage to avoid stale closures.
    const latest = loadCompanionStore();
    const next = mutate(latest);
    saveCompanionStore(next);
    setState(next);
  }, []);

  return [state, update];
}

export function useActiveEdition(): {
  activeEditionKey: EditionKey | null;
  switchTo: (key: EditionKey) => void;
} {
  const [state, update] = useCompanionStore();
  return {
    activeEditionKey: state.activeEditionKey,
    switchTo: (key) => update((store) => switchEdition(store, key)),
  };
}

export function useEditionProgress(key: EditionKey | null): {
  progress: EditionProgress;
  setIntent: (intent: EntryIntent) => void;
  setMusic: (music: MusicState) => void;
  setTravel: (travel: TravelState) => void;
  setChoices: (choices: OnboardingState) => void;
  saveArticle: (slug: string) => void;
  removeArticle: (slug: string) => void;
  clearData: () => void;
  setJourney: (mode: JourneyMode) => void;
  setPersona: (persona: JourneyPersona) => void;
  setPosition: (position: JourneyPosition) => void;
  setPersonaDone: (done: boolean) => void;
} {
  const [state, update] = useCompanionStore();
  const progress = key ? progressOf(state, key) : { ...EMPTY_PROGRESS };

  return useMemo(
    () => ({
      progress,
      setIntent: (intent: EntryIntent) => key && update((s) => setIntent(s, key, intent)),
      setMusic: (music: MusicState) => key && update((s) => setMusicState(s, key, music)),
      setTravel: (travel: TravelState) => key && update((s) => setTravelState(s, key, travel)),
      setChoices: (choices: OnboardingState) => key && update((s) => setChoices(s, key, choices)),
      saveArticle: (slug: string) => key && update((s) => saveArticleSlug(s, key, slug)),
      removeArticle: (slug: string) => key && update((s) => removeArticleSlug(s, key, slug)),
      clearData: () => key && update((s) => clearEditionData(s, key)),
      setJourney: (mode: JourneyMode) => key && update((s) => setJourneyMode(s, key, mode)),
      setPersona: (persona: JourneyPersona) => key && update((s) => setJourneyPersona(s, key, persona)),
      setPosition: (position: JourneyPosition) => key && update((s) => setJourneyPosition(s, key, position)),
      setPersonaDone: (done: boolean) => key && update((s) => setJourneyPersonaDone(s, key, done)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, progress.music, progress.travel, progress.intentSeen, progress.savedArticleSlugs.length,
     progress.journeyMode, progress.journeyPersonaDone],
  );
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/** Reset storage error state (for tests only). */
export function __resetStorageError(): void {
  lastStorageError = null;
}
