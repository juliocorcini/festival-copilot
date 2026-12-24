/**
 * Transport conflict tooling (LEIA step 07).
 *
 * - Plan integration: tight walks between consecutive locked sets (timetable editions).
 * - Last-show vs boarding deadline calculator (shuttle / ride conflict).
 */

import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useLanguage } from "../app/settings";
import type { PlanSlot } from "../domain/types";
import type { TravelMatrix } from "../domain/types";

const MIN = 60_000;

// ---------------------------------------------------------------------------
// Plan: stage-to-stage tight arrival
// ---------------------------------------------------------------------------

export interface PlanTransportConflict {
  setId: string;
  fromSetId: string;
  walkMinutes: number;
  bufferMinutes: number;
  shortfallMinutes: number;
}

/** Flag sets that start before you can arrive (prev end + walk + buffer). */
export function detectPlanTransportConflicts(
  slots: PlanSlot[],
  travel: TravelMatrix,
  bufferMinutes = 5,
): PlanTransportConflict[] {
  if (slots.length < 2) return [];
  const sorted = [...slots].sort((a, b) => a.startMs - b.startMs);
  const conflicts: PlanTransportConflict[] = [];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const next = sorted[i]!;
    const walk = Math.max(0, travel.minutesBetween(prev.stageId, next.stageId));
    const arrivalMs = prev.endMs + walk * MIN;
    const latestOk = next.startMs - bufferMinutes * MIN;
    if (arrivalMs > latestOk) {
      conflicts.push({
        setId: next.setId,
        fromSetId: prev.setId,
        walkMinutes: walk,
        bufferMinutes,
        shortfallMinutes: Math.ceil((arrivalMs - latestOk) / MIN),
      });
    }
  }
  return conflicts;
}

export function conflictForSet(
  conflicts: PlanTransportConflict[],
  setId: string,
): PlanTransportConflict | undefined {
  return conflicts.find((c) => c.setId === setId);
}

interface TransportConflictIconProps {
  conflict: PlanTransportConflict | undefined;
  lang: "en" | "pt";
  style?: CSSProperties;
}

/** Warning icon for a plan row — coordinator renders next to set title when conflict exists. */
export function TransportConflictIcon({ conflict, lang, style }: TransportConflictIconProps): JSX.Element | null {
  if (!conflict) return null;
  const title =
    lang === "pt"
      ? `Chegada apertada: caminhada ${conflict.walkMinutes} min + ${conflict.bufferMinutes} min de margem`
      : `Tight arrival: ${conflict.walkMinutes} min walk + ${conflict.bufferMinutes} min buffer`;
  return (
    <span
      className="ms"
      title={title}
      aria-label={title}
      data-testid={`transport-conflict-${conflict.setId}`}
      style={{ color: "var(--warn, #e8a020)", fontSize: 18, ...style }}
    >
      warning
    </span>
  );
}

interface PlanTransportConflictListProps {
  slots: PlanSlot[];
  travel: TravelMatrix;
  bufferMinutes?: number;
  lang?: "en" | "pt";
}

/** Summary banner for My Plan — only meaningful when conflicts.length > 0. */
export function PlanTransportConflictBanner({
  slots,
  travel,
  bufferMinutes = 5,
  lang = "en",
}: PlanTransportConflictListProps): JSX.Element | null {
  const conflicts = useMemo(() => detectPlanTransportConflicts(slots, travel, bufferMinutes), [slots, travel, bufferMinutes]);
  if (conflicts.length === 0) return null;

  return (
    <div className="glass" data-testid="plan-transport-conflicts" style={{ padding: 12, marginBottom: 12, fontSize: 14 }}>
      <span className="ms" style={{ color: "var(--warn, #e8a020)", verticalAlign: "middle" }}>
        warning
      </span>{" "}
      {lang === "pt"
        ? `${conflicts.length} horário(s) com conflito de deslocamento entre palcos.`
        : `${conflicts.length} set(s) have a tight walk from the previous stage.`}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Last show vs ride (LEIA pure formula)
// ---------------------------------------------------------------------------

export interface LastShowConflict {
  timeLostMs: number;
  departureTime: string;
  fullConflict: boolean;
  isSimulation: boolean;
}

export function calculateLastShowConflict(
  showStartMs: number,
  showEndMs: number,
  boardingDeadlineMs: number | null,
  walkMinutes: number,
  marginMinutes: number,
  hasPublishedDeadline = true,
): LastShowConflict | null {
  if (boardingDeadlineMs === null) return null;
  if (!Number.isFinite(showStartMs) || !Number.isFinite(showEndMs) || !Number.isFinite(boardingDeadlineMs)) return null;
  if (!Number.isFinite(walkMinutes) || walkMinutes < 0) return null;
  if (!Number.isFinite(marginMinutes) || marginMinutes < 0) return null;

  const walkMs = walkMinutes * MIN;
  const marginMs = marginMinutes * MIN;
  const departureMs = boardingDeadlineMs - walkMs - marginMs;
  const timeLostMs = Math.max(0, showEndMs - Math.max(showStartMs, departureMs));
  const fullConflict = departureMs <= showStartMs;

  return {
    timeLostMs,
    departureTime: new Date(departureMs).toISOString(),
    fullConflict,
    isSimulation: !hasPublishedDeadline,
  };
}

function timeToMs(hhmm: string, refDate: string): number | null {
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  const base = new Date(refDate);
  base.setHours(h, m, 0, 0);
  if (h < 6) base.setDate(base.getDate() + 1);
  return base.getTime();
}

function formatMinutes(ms: number): string {
  const mins = Math.round(ms / MIN);
  if (mins < 60) return `${mins}min`;
  const h = Math.floor(mins / 60);
  const rm = mins % 60;
  return rm > 0 ? `${h}h${rm}min` : `${h}h`;
}

const RIDE_LABELS = {
  en: {
    title: "Last show vs ride",
    subtitle: "Will you miss part of the last show to catch your ride?",
    showStart: "Show starts",
    showEnd: "Show ends",
    deadline: "Boarding deadline",
    walk: "Walk to exit (min)",
    margin: "Safety margin (min)",
    published: "Published deadline",
    estimated: "My estimate",
    noConflict: "No conflict — you can watch the full show.",
    conflict: "You would lose {time} of the show.",
    fullConflict: "You would miss the entire show.",
    simulation: "Estimate only — no published deadline.",
    mustLeave: "Leave by",
  },
  pt: {
    title: "Último show vs condução",
    subtitle: "Vai perder parte do último show para pegar o transporte?",
    showStart: "Início do show",
    showEnd: "Fim do show",
    deadline: "Prazo de embarque",
    walk: "Caminhada até saída (min)",
    margin: "Margem de segurança (min)",
    published: "Prazo publicado",
    estimated: "Minha estimativa",
    noConflict: "Sem conflito — dá para ver o show inteiro.",
    conflict: "Você perderia {time} do show.",
    fullConflict: "Você perderia o show inteiro.",
    simulation: "Apenas estimativa — sem prazo publicado.",
    mustLeave: "Saia até",
  },
};

export function LastShowConflictPanel({ referenceDate }: { referenceDate?: string }): JSX.Element {
  const { language: lang } = useLanguage();
  const t = lang === "pt" ? RIDE_LABELS.pt : RIDE_LABELS.en;
  const refDate = referenceDate ?? new Date().toISOString().split("T")[0]!;

  const [showStart, setShowStart] = useState("23:45");
  const [showEnd, setShowEnd] = useState("00:20");
  const [deadline, setDeadline] = useState("00:30");
  const [walkMin, setWalkMin] = useState("20");
  const [marginMin, setMarginMin] = useState("10");
  const [isPublished, setIsPublished] = useState(true);

  const conflict = useMemo(() => {
    const startMs = timeToMs(showStart, refDate);
    const endMs = timeToMs(showEnd, refDate);
    const deadlineMs = timeToMs(deadline, refDate);
    const walk = parseInt(walkMin, 10);
    const margin = parseInt(marginMin, 10);
    if (startMs === null || endMs === null || deadlineMs === null) return null;
    if (!Number.isFinite(walk) || !Number.isFinite(margin)) return null;
    return calculateLastShowConflict(startMs, endMs, deadlineMs, walk, margin, isPublished);
  }, [showStart, showEnd, deadline, walkMin, marginMin, isPublished, refDate]);

  const handleDigits = useCallback((setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value.replace(/\D/g, ""));
  }, []);

  return (
    <section data-testid="transport-conflict-ride">
      <h4 style={{ marginTop: 0 }}>{t.title}</h4>
      <p className="row-sub" style={{ marginBottom: 12 }}>
        {t.subtitle}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label={t.showStart}>
          <input className="block-input" type="time" value={showStart} onChange={(e) => setShowStart(e.target.value)} data-testid="conflict-show-start" />
        </Field>
        <Field label={t.showEnd}>
          <input className="block-input" type="time" value={showEnd} onChange={(e) => setShowEnd(e.target.value)} data-testid="conflict-show-end" />
        </Field>
        <Field label={t.deadline}>
          <input className="block-input" type="time" value={deadline} onChange={(e) => setDeadline(e.target.value)} data-testid="conflict-deadline" />
        </Field>
        <Field label={t.walk}>
          <input className="block-input" type="number" min={0} value={walkMin} onChange={handleDigits(setWalkMin)} data-testid="conflict-walk" />
        </Field>
        <Field label={t.margin}>
          <input className="block-input" type="number" min={0} value={marginMin} onChange={handleDigits(setMarginMin)} data-testid="conflict-margin" />
        </Field>
        <div style={{ display: "flex", alignItems: "end", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className={`chip ${isPublished ? "on" : ""}`} onClick={() => setIsPublished(true)}>
            {t.published}
          </button>
          <button type="button" className={`chip ${!isPublished ? "on" : ""}`} onClick={() => setIsPublished(false)}>
            {t.estimated}
          </button>
        </div>
      </div>
      {conflict && (
        <div style={{ marginTop: 16, padding: 12 }} className="glass" data-testid="conflict-result">
          {conflict.timeLostMs === 0 ? (
            <p>✓ {t.noConflict}</p>
          ) : conflict.fullConflict ? (
            <p>⚠ {t.fullConflict}</p>
          ) : (
            <p>⚠ {t.conflict.replace("{time}", formatMinutes(conflict.timeLostMs))}</p>
          )}
          <p className="row-sub">
            {t.mustLeave} {conflict.departureTime.substring(11, 16)}
          </p>
          {conflict.isSimulation && <p className="row-sub" style={{ fontStyle: "italic" }}>{t.simulation}</p>}
        </div>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="block-field">
      <label className="block-label">{label}</label>
      {children}
    </div>
  );
}