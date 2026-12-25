/**
 * Trip planner (LEIA step 06): checklist, travel details, budget, Pearls tools.
 * Persisted per edition via useTrip / fp.companion.v1.
 */

import { useCallback, useMemo, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "../../app/settings";
import {
  checklistProgress,
  type ChecklistItem,
  type ChecklistStatus,
  type DayOfPlan,
  type PassType,
  type StayType,
  useTrip,
} from "../../data/useCompanion";
import type { EditionKey } from "../../domain/edition";
import { PearlsCalculator } from "../../components/PearlsCalculator";
import { useT, type MessageKey } from "../../i18n";

interface TripSectionProps {
  editionKey: EditionKey;
  /** Standalone /trip route shows a back affordance via coordinator; optional festival name */
  festivalName?: string;
  /** IANA timezone of the festival edition (e.g. "America/Sao_Paulo"). */
  festivalTz?: string;
}

const PASS_OPTIONS: { id: PassType; labelKey: MessageKey }[] = [
  { id: "dreamville", labelKey: "trip.pass.dreamville" },
  { id: "daypass", labelKey: "trip.pass.daypass" },
  { id: "fullmadness", labelKey: "trip.pass.fullmadness" },
  { id: "other", labelKey: "trip.pass.other" },
  { id: "unknown", labelKey: "trip.pass.unknown" },
];

const STAY_OPTIONS: { id: StayType; labelKey: MessageKey }[] = [
  { id: "camping", labelKey: "trip.stay.camping" },
  { id: "hotel", labelKey: "trip.stay.hotel" },
  { id: "other", labelKey: "trip.stay.other" },
  { id: "unknown", labelKey: "trip.stay.unknown" },
];

const DAY_OF_FIELDS: { field: keyof DayOfPlan; labelKey: MessageKey; placeholderKey: MessageKey }[] = [
  { field: "hotelOrTentRef", labelKey: "trip.dayof.hotelOrTentRef", placeholderKey: "trip.dayof.hotelOrTentRef.placeholder" },
  { field: "departureAddressTime", labelKey: "trip.dayof.departureAddressTime", placeholderKey: "trip.dayof.departureAddressTime.placeholder" },
  { field: "meetingPointRef", labelKey: "trip.dayof.meetingPointRef", placeholderKey: "trip.dayof.meetingPointRef.placeholder" },
  { field: "backupSpot", labelKey: "trip.dayof.backupSpot", placeholderKey: "trip.dayof.backupSpot.placeholder" },
  { field: "returnPointLastBus", labelKey: "trip.dayof.returnPointLastBus", placeholderKey: "trip.dayof.returnPointLastBus.placeholder" },
  { field: "lastStopToBed", labelKey: "trip.dayof.lastStopToBed", placeholderKey: "trip.dayof.lastStopToBed.placeholder" },
  { field: "priorityShow", labelKey: "trip.dayof.priorityShow", placeholderKey: "trip.dayof.priorityShow.placeholder" },
];

const CHECKLIST_GROUPS: { group: ChecklistItem["group"]; titleKey: MessageKey }[] = [
  { group: "before-flight", titleKey: "trip.checklist.beforeFlight" },
  { group: "before-itu", titleKey: "trip.checklist.beforeItu" },
  { group: "after-weekend", titleKey: "trip.checklist.afterWeekend" },
];

export function TripSection({ editionKey, festivalName, festivalTz }: TripSectionProps): JSX.Element {
  const navigate = useNavigate();
  const t = useT();
  const { trip, setTrip, setChecklistItem, setDayOfPlanField, setBudget } = useTrip(editionKey);
  const { done, total, percent } = checklistProgress(trip.checklist);

  const budgetSpent = useMemo(
    () => trip.budget?.items.reduce((sum, line) => sum + line.amount, 0) ?? 0,
    [trip.budget?.items],
  );
  const budgetTotal = trip.budget?.total ?? 0;
  const budgetRemaining = Math.max(0, budgetTotal - budgetSpent);
  const currency = trip.budget?.currency ?? trip.pearls?.currency ?? "EUR";

  const handlePass = useCallback((passType: PassType) => setTrip({ passType }), [setTrip]);
  const handleStay = useCallback((stayType: StayType) => setTrip({ stayType }), [setTrip]);

  const onBudgetTotal = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value === "" ? 0 : Number(e.target.value);
      if (!Number.isFinite(v) || v < 0) return;
      setBudget({
        total: v,
        currency,
        items: trip.budget?.items ?? [],
      });
    },
    [currency, setBudget, trip.budget?.items],
  );

  const onBudgetItemChange = useCallback(
    (index: number, field: "label" | "amount", value: string) => {
      const items = [...(trip.budget?.items ?? [])];
      if (!items[index]) items[index] = { label: "", amount: 0 };
      if (field === "label") items[index] = { ...items[index], label: value };
      else {
        const n = value === "" ? 0 : Number(value);
        if (!Number.isFinite(n) || n < 0) return;
        items[index] = { ...items[index], amount: n };
      }
      setBudget({ total: budgetTotal, currency, items });
    },
    [budgetTotal, currency, setBudget, trip.budget?.items],
  );

  const addBudgetLine = useCallback(() => {
    setBudget({
      total: budgetTotal,
      currency,
      items: [...(trip.budget?.items ?? []), { label: "", amount: 0 }],
    });
  }, [budgetTotal, currency, setBudget, trip.budget?.items]);

  return (
    <div className="screen" data-testid="trip-section">
      {festivalName && (
        <p className="row-sub" style={{ marginBottom: 8 }} data-testid="trip-festival-name">
          {festivalName}
        </p>
      )}

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-travel-details">
        <h3 style={{ marginTop: 0 }}>{t("trip.travelDetails")}</h3>
        <div className="block-field">
          <label className="block-label">{t("trip.departureDate")}</label>
          <input
            className="block-input"
            type="date"
            value={trip.arrivalDate?.slice(0, 10) ?? ""}
            onChange={(e) => setTrip({ arrivalDate: e.target.value })}
            data-testid="trip-departure-date"
          />
        </div>
        <div className="block-field">
          <label className="block-label">{t("trip.returnDate")}</label>
          <input
            className="block-input"
            type="date"
            value={trip.returnDate?.slice(0, 10) ?? ""}
            onChange={(e) => setTrip({ returnDate: e.target.value })}
            data-testid="trip-return-date"
          />
        </div>
        <div className="block-field">
          <label className="block-label">{t("trip.flightTransport")}</label>
          <input
            className="block-input"
            type="text"
            value={trip.flightInfo ?? ""}
            onChange={(e) => setTrip({ flightInfo: e.target.value })}
            placeholder={t("trip.flightPlaceholder")}
            data-testid="trip-flight-info"
          />
        </div>
        <div className="block-field">
          <label className="block-label">{t("trip.airport")}</label>
          <input
            className="block-input"
            type="text"
            value={trip.airport ?? ""}
            onChange={(e) => setTrip({ airport: e.target.value })}
            data-testid="trip-airport"
          />
        </div>
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-profile">
        <h3 style={{ marginTop: 0 }}>{t("trip.passAndStay")}</h3>
        <p className="row-sub" style={{ marginBottom: 8 }}>{t("trip.myPass")}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {PASS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chip ${trip.passType === opt.id ? "on" : ""}`}
              onClick={() => handlePass(opt.id)}
              data-testid={`pass-${opt.id}`}
            >
              {t(opt.labelKey)}
            </button>
          ))}
        </div>
        <p className="row-sub" style={{ marginBottom: 8 }}>{t("trip.stay")}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {STAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chip ${trip.stayType === opt.id ? "on" : ""}`}
              onClick={() => handleStay(opt.id)}
              data-testid={`stay-${opt.id}`}
            >
              {t(opt.labelKey)}
            </button>
          ))}
        </div>
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-budget">
        <h3 style={{ marginTop: 0 }}>{t("trip.budgetTitle")}</h3>
        <div className="block-field">
          <label className="block-label">
            {t("trip.plannedTotal")} ({currency})
          </label>
          <input className="block-input" type="number" min={0} inputMode="decimal" value={budgetTotal || ""} onChange={onBudgetTotal} data-testid="trip-budget-total" />
        </div>
        <BudgetSummary spent={budgetSpent} remaining={budgetRemaining} currency={currency} />
        {(trip.budget?.items ?? []).map((line, index) => (
          <div key={index} style={{ display: "flex", gap: 8, marginTop: 8 }} data-testid={`trip-budget-line-${index}`}>
            <input
              className="block-input"
              style={{ flex: 2 }}
              type="text"
              value={line.label}
              placeholder={t("trip.budgetLabel")}
              onChange={(e) => onBudgetItemChange(index, "label", e.target.value)}
            />
            <input
              className="block-input"
              style={{ flex: 1 }}
              type="number"
              min={0}
              inputMode="decimal"
              value={line.amount || ""}
              onChange={(e) => onBudgetItemChange(index, "amount", e.target.value)}
            />
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={addBudgetLine} data-testid="trip-budget-add">
          + {t("trip.expenseLine")}
        </button>
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-dayof">
        <h3 style={{ marginTop: 0 }}>{t("trip.dayOfTitle")}</h3>
        <p className="row-sub" style={{ fontSize: "0.85rem", marginBottom: 12 }}>
          {t("trip.dayOfPrivacyNote")}
        </p>
        {DAY_OF_FIELDS.map((f) => (
          <DayOfField
            key={f.field}
            field={f.field}
            value={trip.dayOfPlan[f.field] ?? ""}
            onChangeField={setDayOfPlanField}
            labelKey={f.labelKey}
            placeholderKey={f.placeholderKey}
          />
        ))}
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-checklist">
        <h3 style={{ marginTop: 0 }}>
          {t("trip.readyToGo")}{" "}
          <span style={{ fontSize: "0.9rem", color: "var(--muted)" }} data-testid="trip-checklist-progress">
            {done}/{total} ({percent}%)
          </span>
        </h3>
        {CHECKLIST_GROUPS.map((g) => (
          <ChecklistGroup
            key={g.group}
            items={trip.checklist}
            group={g.group}
            titleKey={g.titleKey}
            onToggle={setChecklistItem}
          />
        ))}
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }}>
        <PearlsCalculator key={editionKey} editionKey={editionKey} festivalTz={festivalTz} />
      </section>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
        <button type="button" className="btn btn-primary" onClick={() => navigate("/onboarding/music")} data-testid="trip-switch-music">
          <span className="ms">music_note</span> {t("trip.switchToMusic")}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => navigate("/")} data-testid="trip-back-home">
          {t("trip.backToHome")}
        </button>
      </div>
    </div>
  );
}

function BudgetSummary({
  spent,
  remaining,
  currency,
}: {
  spent: number;
  remaining: number;
  currency: string;
}): JSX.Element {
  const t = useT();
  return (
    <div
      style={{ display: "flex", justifyContent: "space-between", marginTop: 12, fontSize: 14 }}
      data-testid="trip-budget-summary"
    >
      <span>
        {t("trip.budgetSpent")}: <strong>{spent}</strong> {currency}
      </span>
      <span>
        {t("trip.budgetRemaining")}: <strong>{remaining}</strong> {currency}
      </span>
    </div>
  );
}

function DayOfField({
  field,
  value,
  onChangeField,
  labelKey,
  placeholderKey,
}: {
  field: keyof DayOfPlan;
  value: string;
  onChangeField: (field: keyof DayOfPlan, value: string) => void;
  labelKey: MessageKey;
  placeholderKey: MessageKey;
}): JSX.Element {
  const t = useT();
  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => onChangeField(field, e.target.value),
    [onChangeField, field],
  );

  return (
    <div className="block-field" data-testid={`dayof-${field}`}>
      <label className="block-label">{t(labelKey)}</label>
      <input className="block-input" type="text" value={value} onChange={handleChange} placeholder={t(placeholderKey)} />
    </div>
  );
}

function ChecklistGroup({
  items,
  group,
  titleKey,
  onToggle,
}: {
  items: ChecklistItem[];
  group: ChecklistItem["group"];
  titleKey: MessageKey;
  onToggle: (itemId: string, status: ChecklistStatus) => void;
}): JSX.Element {
  const t = useT();
  const filtered = items.filter((i) => i.group === group);

  return (
    <div style={{ marginTop: 16 }} data-testid={`checklist-${group}`}>
      <h4 style={{ marginBottom: 8 }}>{t(titleKey)}</h4>
      {filtered.map((item) => (
        <ChecklistRow key={item.id} item={item} onToggle={onToggle} />
      ))}
    </div>
  );
}

function ChecklistRow({
  item,
  onToggle,
}: {
  item: ChecklistItem;
  onToggle: (itemId: string, status: ChecklistStatus) => void;
}): JSX.Element {
  const { language: lang } = useLanguage();
  const toggleDone = useCallback(() => {
    onToggle(item.id, item.status === "done" ? "pending" : "done");
  }, [item.id, item.status, onToggle]);

  const markNa = useCallback(() => onToggle(item.id, "na"), [item.id, onToggle]);

  return (
    <div
      className="row"
      style={{ alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}
      data-testid={`checklist-item-${item.id}`}
      data-status={item.status}
    >
      <button type="button" className="btn btn-ghost btn-sm" onClick={toggleDone} aria-label={item.status === "done" ? "Undo" : "Mark done"}>
        {item.status === "done" ? "✓" : item.status === "na" ? "—" : "○"}
      </button>
      <span className="row-main" style={{ flex: 1, opacity: item.status === "na" ? 0.5 : 1 }}>
        {lang === "pt" ? item.labelPt : item.labelEn}
      </span>
      {item.status !== "na" && (
        <button type="button" className="chip" onClick={markNa} data-testid={`checklist-na-${item.id}`}>
          N/A
        </button>
      )}
    </div>
  );
}