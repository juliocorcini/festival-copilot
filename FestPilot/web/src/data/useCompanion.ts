/**
 * Trip / Pearls companion hooks (LEIA steps 06–07).
 *
 * Extends fp.companion.v1 without modifying companionStore.ts: trip payloads live in
 * EditionProgress.trip (Record-shaped until coordinator types TripData in the store).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { EditionKey } from "../domain/edition";
import {
  COMPANION_EVENT,
  loadCompanionStore,
  progressOf,
  saveCompanionStore,
  setEditionProgress,
  type CompanionStore,
} from "./companionStore";

// ---------------------------------------------------------------------------
// Trip domain (inline — coordinator may extract to domain/trip.ts)
// ---------------------------------------------------------------------------

export type PassType = "dreamville" | "daypass" | "fullmadness" | "other" | "unknown";
export type StayType = "camping" | "hotel" | "other" | "unknown";
export type ChecklistStatus = "done" | "pending" | "na";

export interface DayOfPlan {
  hotelOrTentRef?: string;
  departureAddressTime?: string;
  meetingPointRef?: string;
  backupSpot?: string;
  returnPointLastBus?: string;
  lastStopToBed?: string;
  priorityShow?: string;
}

export interface ChecklistItem {
  id: string;
  group: "before-flight" | "before-itu" | "after-weekend";
  labelEn: string;
  labelPt: string;
  status: ChecklistStatus;
}

export interface BudgetLine {
  label: string;
  amount: number;
}

export interface TripBudget {
  total: number;
  currency: string;
  items: BudgetLine[];
}

export interface PearlsBudgetState {
  perDayPearls: number | null;
  consumptionDays: number;
  /** Per-day amounts (indexed by day within the chosen dayOption). Null = unset. */
  dayBudgets?: (number | null)[];
  /** Local currency per 1 Pearl (EUR or BRL). Null = unknown (user must enter). */
  pearlRate: number | null;
  currency: string;
}

export interface TripData {
  passType: PassType;
  stayType: StayType;
  airport?: string;
  arrivalDate?: string;
  returnDate?: string;
  flightInfo?: string;
  timezone?: string;
  dayOfPlan: DayOfPlan;
  checklist: ChecklistItem[];
  budget?: TripBudget;
  pearls?: PearlsBudgetState;
  ride?: RideState;
}

export const CHECKLIST_TEMPLATE: Omit<ChecklistItem, "status">[] = [
  { id: "docs-connections", group: "before-flight", labelEn: "Entry documents and connections checked", labelPt: "Documentos e conexões conferidos" },
  { id: "insurance-prescriptions", group: "before-flight", labelEn: "Insurance and prescriptions saved", labelPt: "Seguro e receitas salvos" },
  { id: "tickets-vouchers", group: "before-flight", labelEn: "All tickets personalized, vouchers saved", labelPt: "Ingressos personalizados e vouchers salvos" },
  { id: "payment-data", group: "before-flight", labelEn: "Two ways to pay and a plan for mobile data", labelPt: "Dois meios de pagamento e plano de internet" },
  { id: "address-boarding", group: "before-itu", labelEn: "Address, boarding time and return stop", labelPt: "Endereço, horário e ponto da volta" },
  { id: "tent-or-room", group: "before-itu", labelEn: "Tent equipment or confirmed room", labelPt: "Itens de camping ou quarto confirmado" },
  { id: "forecast-rules", group: "before-itu", labelEn: "Current forecast and gate rules checked", labelPt: "Previsão e regras de entrada conferidas" },
  { id: "personal-items", group: "before-itu", labelEn: "Shoes, jacket, earplugs, cable and ID", labelPt: "Calçado, casaco, protetores, cabo e documento" },
  { id: "locker-belongings", group: "after-weekend", labelEn: "Locker emptied and belongings collected", labelPt: "Armário vazio e pertences recolhidos" },
  { id: "bracelet-refund", group: "after-weekend", labelEn: "Bracelet kept and refund deadline checked", labelPt: "Pulseira guardada e prazo de reembolso visto" },
  { id: "airport-bags", group: "after-weekend", labelEn: "Airport code, bags and departure time checked", labelPt: "Aeroporto, malas e horário do voo conferidos" },
];

export function initChecklist(): ChecklistItem[] {
  return CHECKLIST_TEMPLATE.map((t) => ({ ...t, status: "pending" }));
}

export function checklistProgress(items: ChecklistItem[]): { done: number; total: number; percent: number } {
  const applicable = items.filter((i) => i.status !== "na");
  const done = applicable.filter((i) => i.status === "done").length;
  const total = applicable.length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export function emptyTripData(editionKey?: EditionKey): TripData {
  const { rate, currency } = defaultPearlRate(editionKey ?? "");
  return {
    passType: "unknown",
    stayType: "unknown",
    timezone: editionTimezone(editionKey ?? ""),
    dayOfPlan: {},
    checklist: initChecklist(),
    budget: { total: 0, currency, items: [] },
    pearls: { perDayPearls: null, consumptionDays: 3, pearlRate: rate, currency },
    ride: { ...DEFAULT_RIDE },
  };
}

/**
 * Default currency for a given edition. The rate starts as `null` (unknown) —
 * the user must enter it manually. We never assume an official rate.
 *
 * Currency is inferred from the edition slug (BRL for Brasil, EUR otherwise).
 */
export function defaultPearlRate(editionKey: string): { rate: number | null; currency: string } {
  const k = editionKey.toLowerCase();
  if (k.includes("brasil") || k.includes("brazil")) {
    return { rate: null, currency: "BRL" };
  }
  return { rate: null, currency: "EUR" };
}

/**
 * Resolve the IANA timezone for a known edition slug.
 * Returns undefined for unknown editions — NEVER invents a timezone.
 * IANA identifiers handle DST transitions automatically.
 */
export function editionTimezone(editionKey: string): string | undefined {
  const k = editionKey.toLowerCase();
  if (k.includes("brasil") || k.includes("brazil")) return "America/Sao_Paulo";
  if (k.includes("belgium") || k.includes("belgi")) return "Europe/Brussels";
  return undefined;
}

export interface RideState {
  showStart: string;
  showEnd: string;
  deadline: string;
  walkMin: string;
  marginMin: string;
  isPublished: boolean;
}

export const DEFAULT_RIDE: RideState = {
  showStart: "23:45",
  showEnd: "00:20",
  deadline: "00:30",
  walkMin: "20",
  marginMin: "10",
  isPublished: true,
};

/** Coerce persisted ride blob. Never crashes. Falls back to LEIA defaults. */
export function coerceRide(raw: unknown): RideState {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_RIDE };
  const r = raw as Record<string, unknown>;
  const isTime = (v: unknown): v is string =>
    typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v);
  const isDigits = (v: unknown): v is string =>
    typeof v === "string" && /^\d+$/.test(v);
  return {
    showStart: isTime(r.showStart) ? r.showStart : DEFAULT_RIDE.showStart,
    showEnd: isTime(r.showEnd) ? r.showEnd : DEFAULT_RIDE.showEnd,
    deadline: isTime(r.deadline) ? r.deadline : DEFAULT_RIDE.deadline,
    walkMin: isDigits(r.walkMin) ? r.walkMin : DEFAULT_RIDE.walkMin,
    marginMin: isDigits(r.marginMin) ? r.marginMin : DEFAULT_RIDE.marginMin,
    isPublished: typeof r.isPublished === "boolean" ? r.isPublished : DEFAULT_RIDE.isPublished,
  };
}

function isChecklistItem(x: unknown): x is ChecklistItem {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.status === "string";
}

/** Coerce persisted trip blob into TripData (tolerant of partial / legacy shapes). */
export function normalizeTrip(raw: unknown, editionKey: EditionKey): TripData {
  const base = emptyTripData(editionKey);
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;

  let checklist = base.checklist;
  if (Array.isArray(o.checklist) && o.checklist.every(isChecklistItem)) {
    const byId = new Map(base.checklist.map((i) => [i.id, i]));
    checklist = base.checklist.map((template) => {
      const saved = (o.checklist as ChecklistItem[]).find((c) => c.id === template.id);
      return saved ? { ...template, status: saved.status } : template;
    });
    for (const item of o.checklist as ChecklistItem[]) {
      if (!byId.has(item.id) && isChecklistItem(item)) {
        checklist.push(item);
      }
    }
  }

  const budgetRaw = o.budget;
  let budget = base.budget;
  if (budgetRaw && typeof budgetRaw === "object") {
    const b = budgetRaw as Record<string, unknown>;
    budget = {
      total: typeof b.total === "number" && Number.isFinite(b.total) ? b.total : 0,
      currency: typeof b.currency === "string" ? b.currency : base.budget!.currency,
      items: Array.isArray(b.items)
        ? (b.items as BudgetLine[]).filter((line) => line && typeof line.label === "string" && Number.isFinite(line.amount))
        : [],
    };
  }

  const pearlsRaw = o.pearls ?? (typeof o.pearlRate === "number" ? { pearlRate: o.pearlRate } : undefined);
  let pearls = base.pearls!;
  if (pearlsRaw && typeof pearlsRaw === "object") {
    const p = pearlsRaw as Record<string, unknown>;
    pearls = {
      perDayPearls: typeof p.perDayPearls === "number" && Number.isFinite(p.perDayPearls) && p.perDayPearls >= 0
        ? p.perDayPearls : pearls.perDayPearls,
      consumptionDays: typeof p.consumptionDays === "number" && [1, 3, 4].includes(p.consumptionDays)
        ? p.consumptionDays : pearls.consumptionDays,
      dayBudgets: Array.isArray(p.dayBudgets)
        ? (p.dayBudgets as unknown[]).map((v) =>
            v === null ? null
              : typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10_000 ? v
              : null,
          )
        : undefined,
      pearlRate: typeof p.pearlRate === "number" && Number.isFinite(p.pearlRate) && p.pearlRate > 0
        ? p.pearlRate : pearls.pearlRate,
      currency: typeof p.currency === "string" ? p.currency : pearls.currency,
    };
  }

  return {
    passType: (o.passType as PassType) ?? base.passType,
    stayType: (o.stayType as StayType) ?? base.stayType,
    airport: typeof o.airport === "string" ? o.airport : undefined,
    arrivalDate: typeof o.arrivalDate === "string" ? o.arrivalDate : typeof o.departureDate === "string" ? o.departureDate : undefined,
    returnDate: typeof o.returnDate === "string" ? o.returnDate : undefined,
    flightInfo: typeof o.flightInfo === "string" ? o.flightInfo : undefined,
    timezone: typeof o.timezone === "string" ? o.timezone : editionTimezone(editionKey),
    dayOfPlan: (o.dayOfPlan as DayOfPlan) ?? base.dayOfPlan,
    checklist,
    budget,
    pearls,
    ride: coerceRide(o.ride),
  };
}

/** Whether the NOW trip card should appear (requires trip blob saved for this edition). */
export function hasTripSummary(trip: TripData, persisted: boolean): boolean {
  if (!persisted) return false;
  if (trip.arrivalDate || trip.returnDate || trip.flightInfo || trip.airport) return true;
  if (trip.passType !== "unknown" || trip.stayType !== "unknown") return true;
  const { done } = checklistProgress(trip.checklist);
  if (done > 0) return true;
  if ((trip.budget?.items.length ?? 0) > 0 || (trip.budget?.total ?? 0) > 0) return true;
  if (Object.values(trip.dayOfPlan).some((v) => typeof v === "string" && v.trim() !== "")) return true;
  return true;
}

export function daysUntilDate(isoDate: string | undefined, now = new Date()): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const msPerDay = 86_400_000;
  return Math.ceil((target.getTime() - now.getTime()) / msPerDay);
}

export type TripPhase =
  | "pre-trip"
  | "week-before"
  | "arrival-day"
  | "festival-day"
  | "last-day"
  | "post-festival"
  | "unknown";

export function determineTripPhase(
  now: Date,
  festivalStart?: string,
  festivalEnd?: string,
  arrivalDate?: string,
): TripPhase {
  if (!festivalStart || !festivalEnd) return "unknown";

  const start = new Date(festivalStart);
  const end = new Date(festivalEnd);
  const msPerDay = 86_400_000;
  const daysToStart = (start.getTime() - now.getTime()) / msPerDay;
  const daysToEnd = (end.getTime() - now.getTime()) / msPerDay;

  if (daysToEnd < 0) return "post-festival";
  if (daysToStart <= 0 && daysToEnd >= 0) {
    return daysToEnd <= 0.5 ? "last-day" : "festival-day";
  }

  if (arrivalDate) {
    const arrival = new Date(arrivalDate);
    const daysToArrival = (arrival.getTime() - now.getTime()) / msPerDay;
    if (daysToArrival <= 0 && daysToArrival > -1) return "arrival-day";
  }

  if (daysToStart <= 7) return "week-before";
  return "pre-trip";
}

// ---------------------------------------------------------------------------
// Pure reducers
// ---------------------------------------------------------------------------

export function tripOf(store: CompanionStore, key: EditionKey): TripData {
  const progress = progressOf(store, key);
  return normalizeTrip(progress.trip, key);
}

function writeTrip(store: CompanionStore, key: EditionKey, trip: TripData): CompanionStore {
  const current = progressOf(store, key);
  return setEditionProgress(store, key, {
    ...current,
    travel: current.travel === "notStarted" ? "inProgress" : current.travel,
    trip: trip as unknown as Record<string, unknown>,
  });
}

export function setTripData(store: CompanionStore, key: EditionKey, partial: Partial<TripData>): CompanionStore {
  const existing = tripOf(store, key);
  return writeTrip(store, key, { ...existing, ...partial });
}

export function updateChecklistItem(
  store: CompanionStore,
  key: EditionKey,
  itemId: string,
  status: ChecklistStatus,
): CompanionStore {
  const trip = tripOf(store, key);
  const checklist = trip.checklist.map((item) => (item.id === itemId ? { ...item, status } : item));
  return writeTrip(store, key, { ...trip, checklist });
}

export function updateDayOfPlanField(
  store: CompanionStore,
  key: EditionKey,
  field: keyof DayOfPlan,
  value: string,
): CompanionStore {
  const trip = tripOf(store, key);
  return writeTrip(store, key, {
    ...trip,
    dayOfPlan: { ...trip.dayOfPlan, [field]: value },
  });
}

export function updateTripBudget(store: CompanionStore, key: EditionKey, budget: TripBudget): CompanionStore {
  const trip = tripOf(store, key);
  return writeTrip(store, key, { ...trip, budget });
}

export function updatePearlsState(store: CompanionStore, key: EditionKey, pearls: PearlsBudgetState): CompanionStore {
  const trip = tripOf(store, key);
  return writeTrip(store, key, { ...trip, pearls });
}

export function updateRideState(store: CompanionStore, key: EditionKey, ride: RideState): CompanionStore {
  const trip = tripOf(store, key);
  return writeTrip(store, key, { ...trip, ride });
}

// ---------------------------------------------------------------------------
// React
// ---------------------------------------------------------------------------

function useCompanionUpdate(): [
  CompanionStore,
  (mutate: (store: CompanionStore) => CompanionStore) => void,
] {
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
    const latest = loadCompanionStore();
    const next = mutate(latest);
    saveCompanionStore(next);
    setState(next);
  }, []);

  return [state, update];
}

export function useTrip(editionKey: EditionKey | null): {
  trip: TripData;
  tripPersisted: boolean;
  setTrip: (partial: Partial<TripData>) => void;
  setChecklistItem: (itemId: string, status: ChecklistStatus) => void;
  setDayOfPlanField: (field: keyof DayOfPlan, value: string) => void;
  setBudget: (budget: TripBudget) => void;
  setPearls: (pearls: PearlsBudgetState) => void;
  setRide: (ride: RideState) => void;
} {
  const [state, update] = useCompanionUpdate();
  const trip = editionKey ? tripOf(state, editionKey) : emptyTripData(editionKey ?? "");
  const tripPersisted = editionKey ? progressOf(state, editionKey).trip !== undefined : false;

  return useMemo(
    () => ({
      trip,
      tripPersisted,
      setTrip: (partial) => editionKey && update((s) => setTripData(s, editionKey, partial)),
      setChecklistItem: (itemId, status) =>
        editionKey && update((s) => updateChecklistItem(s, editionKey, itemId, status)),
      setDayOfPlanField: (field, value) =>
        editionKey && update((s) => updateDayOfPlanField(s, editionKey, field, value)),
      setBudget: (budget) => editionKey && update((s) => updateTripBudget(s, editionKey, budget)),
      setPearls: (pearls) => editionKey && update((s) => updatePearlsState(s, editionKey, pearls)),
      setRide: (ride) => editionKey && update((s) => updateRideState(s, editionKey, ride)),
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
    [editionKey, tripPersisted, trip.arrivalDate, trip.returnDate, trip.checklist, trip.budget, trip.pearls, trip.passType, trip.ride],
  );
}