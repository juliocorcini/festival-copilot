/**
 * Pearls budget + currency converter (LEIA step 07).
 * Rates and per-day choices persist in companion trip.pearls per edition.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useLanguage } from "../app/settings";
import type { EditionKey } from "../domain/edition";
import { useTrip } from "../data/useCompanion";
import { useT, type MessageKey, type TranslateFn } from "../i18n";
import { LastShowConflictPanel } from "./TransportConflict";

export const QUICK_PRESETS = [40, 50, 60] as const;
export const DAY_OPTIONS = [1, 3, 4] as const;
export type DayOption = (typeof DAY_OPTIONS)[number];

export interface DayBudget {
  label: string;
  amount: number | null;
}

const DAY_LABEL_KEYS: Record<DayOption, MessageKey[]> = {
  1: ["trip.pearls.weekday.saturday"],
  3: ["trip.pearls.weekday.friday", "trip.pearls.weekday.saturday", "trip.pearls.weekday.sunday"],
  4: ["trip.pearls.weekday.thursday", "trip.pearls.weekday.friday", "trip.pearls.weekday.saturday", "trip.pearls.weekday.sunday"],
};

const COMMON_ITEMS: { id: string; pearls: number; labelKey: MessageKey }[] = [
  { id: "beer", pearls: 4, labelKey: "trip.pearls.item.beer" },
  { id: "water", pearls: 2, labelKey: "trip.pearls.item.water" },
  { id: "meal", pearls: 14, labelKey: "trip.pearls.item.meal" },
];

function initDayBudgets(
  dayOption: DayOption,
  t: TranslateFn,
  perDay: number | null,
  persisted?: (number | null)[],
): DayBudget[] {
  const keys = DAY_LABEL_KEYS[dayOption];
  return keys.map((key, i) => ({
    label: t(key),
    amount: persisted && i < persisted.length ? persisted[i] : perDay,
  }));
}

function presetTotal(perDay: number, days: number): number {
  return perDay * days;
}

function presetTable(): { perDay: number; totals: Record<DayOption, number> }[] {
  return QUICK_PRESETS.map((perDay) => ({
    perDay,
    totals: Object.fromEntries(DAY_OPTIONS.map((d) => [d, presetTotal(perDay, d)])) as Record<DayOption, number>,
  }));
}

interface PearlsCalculatorProps {
  editionKey: EditionKey;
}

export function PearlsCalculator({ editionKey }: PearlsCalculatorProps): JSX.Element {
  const t = useT();
  const { language } = useLanguage();
  const { trip, setPearls } = useTrip(editionKey);
  const pearls = trip.pearls!;
  const [dayOption, setDayOption] = useState<DayOption>(
    pearls.consumptionDays === 1 ? 1 : pearls.consumptionDays === 4 ? 4 : 3,
  );
  const [days, setDays] = useState<DayBudget[]>(() =>
    initDayBudgets(dayOption, t, pearls.perDayPearls, pearls.dayBudgets),
  );
  const [convMode, setConvMode] = useState<"pearls-to-money" | "money-to-pearls">("pearls-to-money");
  const [convInput, setConvInput] = useState("");

  useEffect(() => {
    setDays((prev) => {
      const labels = initDayBudgets(dayOption, t, null);
      return prev.map((d, i) => ({ ...d, label: labels[i]?.label ?? d.label }));
    });
  }, [language, dayOption, t]);

  const grandTotal = useMemo(() => {
    let sum = 0;
    for (const d of days) {
      if (d.amount === null || !Number.isFinite(d.amount)) continue;
      sum += d.amount;
    }
    return sum;
  }, [days]);

  const table = presetTable();

  const handleDayOption = useCallback(
    (opt: DayOption) => {
      setDayOption(opt);
      const nextDays = initDayBudgets(opt, t, pearls.perDayPearls);
      setDays(nextDays);
      setPearls({ ...pearls, perDayPearls: pearls.perDayPearls, consumptionDays: opt, dayBudgets: nextDays.map((d) => d.amount) });
    },
    [t, pearls, setPearls],
  );

  const handlePreset = useCallback(
    (preset: number) => {
      const nextDays = days.map((d) => ({ ...d, amount: preset }));
      setDays(nextDays);
      setPearls({ ...pearls, perDayPearls: preset, consumptionDays: dayOption, dayBudgets: nextDays.map((d) => d.amount) });
    },
    [dayOption, days, pearls, setPearls],
  );

  // Refs for stable access in useEffect (avoids stale closures / infinite re-trigger).
  const pearlsRef = useRef(pearls);
  pearlsRef.current = pearls;
  const setPearlsRef = useRef(setPearls);
  setPearlsRef.current = setPearls;

  // Persist dayBudgets after each render where days or dayOption changed.
  // React 18 defers updater execution, so we cannot capture the next state inline.
  // useEffect runs post-render when days has the committed value.
  const isFirstMount = useRef(true);
  useEffect(() => {
    if (isFirstMount.current) { isFirstMount.current = false; return; }
    const budgets = days.map((d) => d.amount);
    setPearlsRef.current({ ...pearlsRef.current, dayBudgets: budgets, consumptionDays: dayOption });
  }, [days, dayOption]);

  const handleDayChange = useCallback((index: number, value: string) => {
    const parsed = value === "" ? null : Number(value);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) return;
    setDays((prev) => prev.map((d, i) => (i === index ? { ...d, amount: parsed } : d)));
  }, []);

  const onRateChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      if (raw === "" || raw === "0") {
        setPearls({ ...pearls, pearlRate: null });
        return;
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0) return;
      setPearls({ ...pearls, pearlRate: n });
    },
    [pearls, setPearls],
  );

  const hasRate = typeof pearls.pearlRate === "number" && pearls.pearlRate > 0;

  const converted = useMemo(() => {
    const n = Number(convInput);
    if (!Number.isFinite(n) || n < 0 || !hasRate) return null;
    if (convMode === "pearls-to-money") {
      return Math.round(n * pearls.pearlRate! * 100) / 100;
    }
    return Math.round((n / pearls.pearlRate!) * 100) / 100;
  }, [convInput, convMode, pearls.pearlRate, hasRate]);

  return (
    <div data-testid="pearls-calculator">
      <h3 style={{ marginTop: 0 }}>{t("trip.pearls.title")}</h3>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        {DAY_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            className={`chip ${dayOption === opt ? "on" : ""}`}
            onClick={() => handleDayOption(opt)}
            data-testid={`pearls-days-${opt}`}
          >
            {opt} {opt === 1 ? t("trip.pearls.day") : t("trip.pearls.days")}
            {opt === 4 ? t("trip.pearls.gatheringSuffix") : ""}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        {QUICK_PRESETS.map((preset) => (
          <button key={preset} type="button" className="chip" onClick={() => handlePreset(preset)} data-testid={`pearls-preset-${preset}`}>
            {t("trip.pearls.perDayPreset", { n: preset })}
          </button>
        ))}
      </div>

      <div data-testid="pearls-day-inputs">
        {days.map((day, i) => (
          <div key={day.label} className="block-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label className="block-label" style={{ minWidth: 72, margin: 0 }}>
              {day.label}
            </label>
            <input
              className="block-input"
              type="number"
              min={0}
              inputMode="decimal"
              value={day.amount ?? ""}
              onChange={(e) => handleDayChange(i, e.target.value)}
              data-testid={`pearls-day-${i}`}
            />
            <span className="row-sub">Pearls</span>
          </div>
        ))}
      </div>

      <details style={{ marginTop: 12 }}>
        <summary style={{ cursor: "pointer", color: "var(--accent)" }}>
          {t("trip.pearls.referenceTable")}
        </summary>
        <table style={{ width: "100%", marginTop: 8, fontSize: 13 }} data-testid="pearls-table">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>{t("trip.pearls.perPersonDay")}</th>
              {DAY_OPTIONS.map((d) => (
                <th key={d} style={{ textAlign: "right" }}>
                  {d}d
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr key={row.perDay}>
                <td>{row.perDay} Pearls</td>
                {DAY_OPTIONS.map((d) => (
                  <td key={d} style={{ textAlign: "right" }}>
                    {row.totals[d]} Pearls
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <div className="glass" style={{ marginTop: 16, padding: 12, display: "flex", justifyContent: "space-between" }} data-testid="pearls-total">
        <span style={{ fontWeight: 700 }}>{t("trip.pearls.total")}</span>
        <span style={{ fontWeight: 700 }} data-testid="pearls-grand-total">
          {grandTotal} Pearls
        </span>
      </div>

      <section style={{ marginTop: 24 }} data-testid="pearls-converter">
        <h4>{t("trip.pearls.converterTitle")}</h4>
        <div className="block-field">
          <label className="block-label">
            {t("trip.pearls.rateLabel")} — {pearls.currency}
          </label>
          <input className="block-input" type="number" min={0.01} step="0.01" value={pearls.pearlRate ?? ""} onChange={onRateChange} placeholder={t("trip.pearls.ratePlaceholder")} data-testid="pearls-rate" />
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <button
            type="button"
            className={`chip ${convMode === "pearls-to-money" ? "on" : ""}`}
            onClick={() => setConvMode("pearls-to-money")}
          >
            Pearls → {pearls.currency}
          </button>
          <button
            type="button"
            className={`chip ${convMode === "money-to-pearls" ? "on" : ""}`}
            onClick={() => setConvMode("money-to-pearls")}
          >
            {pearls.currency} → Pearls
          </button>
        </div>
        <input
          className="block-input"
          type="number"
          min={0}
          inputMode="decimal"
          value={convInput}
          onChange={(e) => setConvInput(e.target.value)}
          placeholder={t("trip.pearls.amountPlaceholder")}
          data-testid="pearls-conv-input"
        />
        {!hasRate && (
          <p style={{ marginTop: 8, color: "var(--muted)", fontSize: 13 }} data-testid="pearls-no-rate">
            {t("trip.pearls.enterRate")}
          </p>
        )}
        {converted !== null && convInput !== "" && (
          <p style={{ marginTop: 8 }} data-testid="pearls-conv-result">
            = {converted} {convMode === "pearls-to-money" ? pearls.currency : "Pearls"}
          </p>
        )}
      </section>

      <section style={{ marginTop: 20 }} data-testid="pearls-common-prices">
        <h4>{t("trip.pearls.commonPrices")}</h4>
        <ul style={{ paddingLeft: 18, margin: 0 }}>
          {COMMON_ITEMS.map((item) => (
            <li key={item.id} style={{ marginBottom: 4 }}>
              {t(item.labelKey)}: {item.pearls} Pearls
              {hasRate && (
                <span className="row-sub">
                  {" "}
                  (~{Math.round(item.pearls * pearls.pearlRate! * 100) / 100} {pearls.currency})
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div style={{ marginTop: 24 }}>
        <LastShowConflictPanel />
      </div>
    </div>
  );
}