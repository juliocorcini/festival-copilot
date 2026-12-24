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

interface TripSectionProps {
  editionKey: EditionKey;
  /** Standalone /trip route shows a back affordance via coordinator; optional festival name */
  festivalName?: string;
}

const PASS_OPTIONS: { id: PassType; labelEn: string; labelPt: string }[] = [
  { id: "dreamville", labelEn: "DreamVille", labelPt: "DreamVille" },
  { id: "daypass", labelEn: "Day Pass", labelPt: "Day Pass" },
  { id: "fullmadness", labelEn: "Full Madness", labelPt: "Full Madness" },
  { id: "other", labelEn: "Other", labelPt: "Outro" },
  { id: "unknown", labelEn: "Not sure yet", labelPt: "Ainda não sei" },
];

const STAY_OPTIONS: { id: StayType; labelEn: string; labelPt: string }[] = [
  { id: "camping", labelEn: "Camping", labelPt: "Camping" },
  { id: "hotel", labelEn: "Hotel", labelPt: "Hotel" },
  { id: "other", labelEn: "Other", labelPt: "Outro" },
  { id: "unknown", labelEn: "Not decided", labelPt: "Não decidi" },
];

const DAY_OF_FIELDS: { field: keyof DayOfPlan; labelEn: string; labelPt: string; placeholder: string }[] = [
  { field: "hotelOrTentRef", labelEn: "Hotel or tent landmark", labelPt: "Hotel ou referência da barraca", placeholder: "e.g. DreamVille Zone 2, row C" },
  { field: "departureAddressTime", labelEn: "Departure • address and time", labelPt: "Ida • endereço e horário", placeholder: "e.g. Hotel Ibis, 08:00" },
  { field: "meetingPointRef", labelEn: "Meeting point • landmark and time", labelPt: "Encontro • referência e horário", placeholder: "e.g. MainStage entrance, 15:00" },
  { field: "backupSpot", labelEn: "Backup spot if the group splits", labelPt: "Ponto alternativo se a turma separar", placeholder: "e.g. Food court near Freedom stage" },
  { field: "returnPointLastBus", labelEn: "Return • meeting point and last bus", labelPt: "Volta • ponto e último ônibus", placeholder: "e.g. Gate A shuttle, last at 02:00" },
  { field: "lastStopToBed", labelEn: "From the last stop to my bed", labelPt: "Da última parada até a hospedagem", placeholder: "e.g. 10 min walk to DreamVille" },
  { field: "priorityShow", labelEn: "A show I want to see • stage and time", labelPt: "Show que quero ver • palco e horário", placeholder: "e.g. MainStage, 23:00" },
];

export function TripSection({ editionKey, festivalName }: TripSectionProps): JSX.Element {
  const navigate = useNavigate();
  const { language: lang } = useLanguage();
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
        <h3 style={{ marginTop: 0 }}>{lang === "pt" ? "Detalhes da viagem" : "Travel details"}</h3>
        <div className="block-field">
          <label className="block-label">{lang === "pt" ? "Data de ida" : "Departure date"}</label>
          <input
            className="block-input"
            type="date"
            value={trip.arrivalDate?.slice(0, 10) ?? ""}
            onChange={(e) => setTrip({ arrivalDate: e.target.value })}
            data-testid="trip-departure-date"
          />
        </div>
        <div className="block-field">
          <label className="block-label">{lang === "pt" ? "Data de volta" : "Return date"}</label>
          <input
            className="block-input"
            type="date"
            value={trip.returnDate?.slice(0, 10) ?? ""}
            onChange={(e) => setTrip({ returnDate: e.target.value })}
            data-testid="trip-return-date"
          />
        </div>
        <div className="block-field">
          <label className="block-label">{lang === "pt" ? "Voo / transporte" : "Flight / transport"}</label>
          <input
            className="block-input"
            type="text"
            value={trip.flightInfo ?? ""}
            onChange={(e) => setTrip({ flightInfo: e.target.value })}
            placeholder={lang === "pt" ? "Ex.: GRU → BRU, TAM 1234" : "e.g. GRU → BRU, flight AA123"}
            data-testid="trip-flight-info"
          />
        </div>
        <div className="block-field">
          <label className="block-label">{lang === "pt" ? "Aeroporto" : "Airport"}</label>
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
        <h3 style={{ marginTop: 0 }}>{lang === "pt" ? "Ingresso e hospedagem" : "Pass & stay"}</h3>
        <p className="row-sub" style={{ marginBottom: 8 }}>{lang === "pt" ? "Meu ingresso" : "My pass"}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {PASS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chip ${trip.passType === opt.id ? "on" : ""}`}
              onClick={() => handlePass(opt.id)}
              data-testid={`pass-${opt.id}`}
            >
              {lang === "pt" ? opt.labelPt : opt.labelEn}
            </button>
          ))}
        </div>
        <p className="row-sub" style={{ marginBottom: 8 }}>{lang === "pt" ? "Hospedagem" : "Stay"}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {STAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chip ${trip.stayType === opt.id ? "on" : ""}`}
              onClick={() => handleStay(opt.id)}
              data-testid={`stay-${opt.id}`}
            >
              {lang === "pt" ? opt.labelPt : opt.labelEn}
            </button>
          ))}
        </div>
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-budget">
        <h3 style={{ marginTop: 0 }}>{lang === "pt" ? "Orçamento da viagem" : "Trip budget"}</h3>
        <div className="block-field">
          <label className="block-label">{lang === "pt" ? "Total planejado" : "Planned total"} ({currency})</label>
          <input className="block-input" type="number" min={0} inputMode="decimal" value={budgetTotal || ""} onChange={onBudgetTotal} data-testid="trip-budget-total" />
        </div>
        <BudgetSummary lang={lang} spent={budgetSpent} remaining={budgetRemaining} currency={currency} />
        {(trip.budget?.items ?? []).map((line, index) => (
          <div key={index} style={{ display: "flex", gap: 8, marginTop: 8 }} data-testid={`trip-budget-line-${index}`}>
            <input
              className="block-input"
              style={{ flex: 2 }}
              type="text"
              value={line.label}
              placeholder={lang === "pt" ? "Descrição" : "Label"}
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
          + {lang === "pt" ? "Linha de gasto" : "Expense line"}
        </button>
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-dayof">
        <h3 style={{ marginTop: 0 }}>{lang === "pt" ? "Meu plano no festival" : "My day-of plan"}</h3>
        <p className="row-sub" style={{ fontSize: "0.85rem", marginBottom: 12 }}>
          {lang === "pt"
            ? "Preencha e salve no celular. Deixe senhas e códigos de fora."
            : "Fill in and save on your phone. Leave out booking codes and passwords."}
        </p>
        {DAY_OF_FIELDS.map((f) => (
          <DayOfField
            key={f.field}
            field={f.field}
            value={trip.dayOfPlan[f.field] ?? ""}
            onChangeField={setDayOfPlanField}
            labelEn={f.labelEn}
            labelPt={f.labelPt}
            placeholder={f.placeholder}
            lang={lang}
          />
        ))}
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }} data-testid="trip-checklist">
        <h3 style={{ marginTop: 0 }}>
          {lang === "pt" ? "Tudo pronto?" : "Ready to go?"}{" "}
          <span style={{ fontSize: "0.9rem", color: "var(--muted)" }} data-testid="trip-checklist-progress">
            {done}/{total} ({percent}%)
          </span>
        </h3>
        <ChecklistGroup items={trip.checklist} group="before-flight" titleEn="Before the flight" titlePt="Antes do voo" lang={lang} onToggle={setChecklistItem} />
        <ChecklistGroup items={trip.checklist} group="before-itu" titleEn="Before leaving for Itu" titlePt="Antes de sair para Itu" lang={lang} onToggle={setChecklistItem} />
        <ChecklistGroup items={trip.checklist} group="after-weekend" titleEn="After the weekend" titlePt="Depois do festival" lang={lang} onToggle={setChecklistItem} />
      </section>

      <section className="glass" style={{ padding: 16, marginBottom: 16 }}>
        <PearlsCalculator editionKey={editionKey} />
      </section>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
        <button type="button" className="btn btn-primary" onClick={() => navigate("/onboarding/music")} data-testid="trip-switch-music">
          <span className="ms">music_note</span> {lang === "pt" ? "Montar meu lineup" : "Build my lineup"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => navigate("/")} data-testid="trip-back-home">
          {lang === "pt" ? "Ir para Agora" : "Go to Now & Next"}
        </button>
      </div>
    </div>
  );
}

function BudgetSummary({
  lang,
  spent,
  remaining,
  currency,
}: {
  lang: string;
  spent: number;
  remaining: number;
  currency: string;
}): JSX.Element {
  return (
    <div
      style={{ display: "flex", justifyContent: "space-between", marginTop: 12, fontSize: 14 }}
      data-testid="trip-budget-summary"
    >
      <span>
        {lang === "pt" ? "Gasto" : "Spent"}: <strong>{spent}</strong> {currency}
      </span>
      <span>
        {lang === "pt" ? "Restante" : "Remaining"}: <strong>{remaining}</strong> {currency}
      </span>
    </div>
  );
}

function DayOfField({
  field,
  value,
  onChangeField,
  labelEn,
  labelPt,
  placeholder,
  lang,
}: {
  field: keyof DayOfPlan;
  value: string;
  onChangeField: (field: keyof DayOfPlan, value: string) => void;
  labelEn: string;
  labelPt: string;
  placeholder: string;
  lang: string;
}): JSX.Element {
  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => onChangeField(field, e.target.value),
    [onChangeField, field],
  );

  return (
    <div className="block-field" data-testid={`dayof-${field}`}>
      <label className="block-label">{lang === "pt" ? labelPt : labelEn}</label>
      <input className="block-input" type="text" value={value} onChange={handleChange} placeholder={placeholder} />
    </div>
  );
}

function ChecklistGroup({
  items,
  group,
  titleEn,
  titlePt,
  lang,
  onToggle,
}: {
  items: ChecklistItem[];
  group: ChecklistItem["group"];
  titleEn: string;
  titlePt: string;
  lang: string;
  onToggle: (itemId: string, status: ChecklistStatus) => void;
}): JSX.Element {
  const filtered = items.filter((i) => i.group === group);

  return (
    <div style={{ marginTop: 16 }} data-testid={`checklist-${group}`}>
      <h4 style={{ marginBottom: 8 }}>{lang === "pt" ? titlePt : titleEn}</h4>
      {filtered.map((item) => (
        <ChecklistRow key={item.id} item={item} lang={lang} onToggle={onToggle} />
      ))}
    </div>
  );
}

function ChecklistRow({
  item,
  lang,
  onToggle,
}: {
  item: ChecklistItem;
  lang: string;
  onToggle: (itemId: string, status: ChecklistStatus) => void;
}): JSX.Element {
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