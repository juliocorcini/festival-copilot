/**
 * PATCH D-2 v2 — Admin Travel Time Matrix Editor (direction-aware + null ≠ 0)
 *
 * Changes from v1:
 *   - null (empty cell) is distinct from 0 minutes — empty = unknown, 0 = adjacent
 *   - Directed pairs: from→to and to→from can differ (asymmetric)
 *   - Visual indicator for asymmetric pairs
 *   - "Copy A→B to B→A" button for symmetric shortcuts
 *   - Crowded time visible on hover/expand
 *   - Mobile: horizontal scroll with sticky first column
 *   - aria-labels for all inputs
 *   - Input validation: 0–240 range, integer only
 *
 * New file: web/src/admin/AdminTravelTimeEditorScreen.tsx
 * Route: /admin/festivals/:id/travel-times
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  AdminError,
  adminGet,
  adminSend,
  fetchLineupDashboard,
} from "./adminApi";
import { AdminHeader, AdminLoading, AdminErrorState, AdminBanner } from "./AdminUi";

// ---- Types ----

interface TravelTimeDto {
  fromStageId: string;
  toStageId: string;
  minutesTypical: number;
  minutesCrowded: number | null;
}

interface StageInfo {
  id: string;
  name: string;
}

type MatrixKey = `${string}|${string}`;

/**
 * MatrixCell: null = unknown (cell empty), number = curated value.
 * This is the key design decision: null ≠ 0.
 *   - null → "not measured, use coordinate estimate"
 *   - 0    → "stages are adjacent / no walking time"
 */
interface MatrixCell {
  minutesTypical: number | null;
  minutesCrowded: number | null;
}

const MAX_MINUTES = 240;

// ---- API ----

function fetchTravelTimes(festivalId: string, signal?: AbortSignal): Promise<{ times: TravelTimeDto[] }> {
  return adminGet<{ times: TravelTimeDto[] }>(`/festivals/${festivalId}/travel-times`, signal);
}

function saveTravelTimesApi(
  festivalId: string,
  times: TravelTimeDto[]
): Promise<{ ok: boolean; count: number }> {
  return adminSend<{ ok: boolean; count: number }>(`/festivals/${festivalId}/travel-times`, "PUT", { times });
}

// ---- Helpers ----

function matrixKey(from: string, to: string): MatrixKey {
  return `${from}|${to}`;
}

function reverseKey(key: MatrixKey): MatrixKey {
  const [from, to] = key.split("|") as [string, string];
  return `${to}|${from}`;
}

/** Check if from→to and to→from have different typical times (asymmetric). */
function isAsymmetric(matrix: Map<MatrixKey, MatrixCell>, from: string, to: string): boolean {
  const ab = matrix.get(matrixKey(from, to))?.minutesTypical;
  const ba = matrix.get(matrixKey(to, from))?.minutesTypical;
  if (ab === null || ab === undefined || ba === null || ba === undefined) return false;
  return ab !== ba;
}

// ---- Component ----

export function AdminTravelTimeEditorScreen(): JSX.Element {
  const { id: festivalId = "" } = useParams();

  const [stages, setStages] = useState<StageInfo[]>([]);
  const [matrix, setMatrix] = useState<Map<MatrixKey, MatrixCell>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ tone: "ok" | "warn" | "info"; icon: string; message: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [showCrowded, setShowCrowded] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      setLoading(true);
      try {
        const [{ times }, dash] = await Promise.all([
          fetchTravelTimes(festivalId, signal),
          fetchLineupDashboard(festivalId, signal),
        ]);
        if (signal?.aborted) return;

        const stageList = dash.stages.map((s) => ({ id: s.id, name: s.name }));
        setStages(stageList);

        const m = new Map<MatrixKey, MatrixCell>();
        for (const t of times) {
          m.set(matrixKey(t.fromStageId, t.toStageId), {
            minutesTypical: t.minutesTypical,
            minutesCrowded: t.minutesCrowded,
          });
        }
        setMatrix(m);
        setDirty(false);
        setError(null);
      } catch (err) {
        if (!signal?.aborted) setError(err instanceof AdminError ? `Couldn't load data (${err.status}).` : "Couldn't load data.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [festivalId]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  function updateCell(from: string, to: string, field: "minutesTypical" | "minutesCrowded", raw: string): void {
    const key = matrixKey(from, to);
    setMatrix((prev) => {
      const next = new Map(prev);
      const existing = next.get(key) ?? { minutesTypical: null, minutesCrowded: null };

      // null = unknown (empty input), distinct from 0 = adjacent
      if (raw === "") {
        next.set(key, { ...existing, [field]: null });
      } else {
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0 || num > MAX_MINUTES) return prev;
        next.set(key, { ...existing, [field]: Math.round(num) });
      }

      return next;
    });
    setDirty(true);
  }

  /** Fill all B→A with A→B values (make symmetric). */
  function mirrorAll(): void {
    setMatrix((prev) => {
      const next = new Map(prev);
      for (const [key, cell] of prev) {
        if (cell.minutesTypical === null) continue;
        const rev = reverseKey(key);
        if (!next.has(rev) || next.get(rev)!.minutesTypical === null) {
          next.set(rev, { ...cell });
        }
      }
      return next;
    });
    setDirty(true);
    setBanner({ tone: "info", icon: "swap_horiz", message: "Filled empty reverse pairs from existing values." });
  }

  const validTimes = useMemo((): TravelTimeDto[] => {
    const result: TravelTimeDto[] = [];
    for (const [key, cell] of matrix) {
      if (cell.minutesTypical === null) continue; // null = unknown, don't save
      const [from, to] = key.split("|") as [string, string];
      if (!from || !to || from === to) continue;
      result.push({
        fromStageId: from,
        toStageId: to,
        minutesTypical: cell.minutesTypical,
        minutesCrowded: cell.minutesCrowded,
      });
    }
    return result;
  }, [matrix]);

  const asymmetricCount = useMemo(() => {
    let count = 0;
    const seen = new Set<string>();
    for (const [key, cell] of matrix) {
      if (cell.minutesTypical === null || seen.has(key)) continue;
      const [from, to] = key.split("|") as [string, string];
      if (isAsymmetric(matrix, from, to)) {
        count++;
        seen.add(key);
        seen.add(reverseKey(key));
      }
    }
    return count;
  }, [matrix]);

  async function onSave(): Promise<void> {
    setSaving(true);
    setBanner(null);
    try {
      const r = await saveTravelTimesApi(festivalId, validTimes);
      setBanner({ tone: "ok", icon: "check_circle", message: `${r.count} travel time pairs saved.` });
      setDirty(false);
    } catch (err) {
      setBanner({ tone: "warn", icon: "error", message: err instanceof AdminError ? err.message : "Couldn't save travel times." });
    } finally {
      setSaving(false);
    }
  }

  const filledCount = validTimes.length;
  const totalPairs = stages.length * (stages.length - 1);

  // Sticky column styles
  const stickyCol: React.CSSProperties = {
    position: "sticky",
    left: 0,
    background: "var(--surface)",
    zIndex: 1,
  };

  return (
    <div>
      <AdminHeader
        eyebrow={`Festival ${festivalId}`}
        title="Travel Time Matrix"
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => setShowCrowded((p) => !p)}
              aria-label={showCrowded ? "Hide crowded times" : "Show crowded times"}
            >
              <span className="ms">{showCrowded ? "groups" : "group"}</span>
              {showCrowded ? "Hide crowded" : "Show crowded"}
            </button>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={mirrorAll}
              disabled={filledCount === 0}
              aria-label="Fill reverse pairs symmetrically"
            >
              <span className="ms">swap_horiz</span> Mirror all
            </button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={onSave}
              disabled={saving || !dirty}
              aria-label={saving ? "Saving travel times" : "Save travel times"}
            >
              <span className={`ms${saving ? " admin-state-spin" : ""}`}>save</span>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        }
      />

      {banner ? (
        <AdminBanner tone={banner.tone} icon={banner.icon}>
          {banner.message}
        </AdminBanner>
      ) : null}

      {error ? (
        <AdminErrorState message={error} />
      ) : loading ? (
        <AdminLoading />
      ) : stages.length === 0 ? (
        <div className="admin-state">
          <span className="ms">info</span>
          <p>No stages found. Import the lineup first.</p>
        </div>
      ) : (
        <section className="card admin-panel" role="region" aria-label="Travel time matrix">
          <div className="admin-section">
            <span className="ms" aria-hidden="true">directions_walk</span>
            Walking minutes · {filledCount}/{totalPairs} pairs
            {asymmetricCount > 0 && (
              <span style={{ marginLeft: 8, fontSize: 12, color: "var(--warning-ink)" }}>
                ({asymmetricCount} asymmetric)
              </span>
            )}
          </div>
          <p className="admin-muted-p">
            Enter walking time (minutes) between each pair. Direction matters: uphill A→B may differ from B→A.
            Empty = unknown (uses GPS estimate). 0 = adjacent. Max {MAX_MINUTES} min.
          </p>

          <div style={{ overflowX: "auto" }}>
            <table className="admin-table" style={{ fontSize: 12 }} role="grid" aria-label="Travel time matrix">
              <thead>
                <tr>
                  <th style={{ ...stickyCol, minWidth: 100 }} scope="col">From ↓ / To →</th>
                  {stages.map((s) => (
                    <th
                      key={s.id}
                      scope="col"
                      style={{ writingMode: "vertical-lr", whiteSpace: "nowrap", padding: "4px 2px" }}
                    >
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stages.map((from) => (
                  <tr key={from.id}>
                    <th
                      scope="row"
                      style={{ ...stickyCol, fontWeight: 600, whiteSpace: "nowrap" }}
                    >
                      {from.name}
                    </th>
                    {stages.map((to) => {
                      if (from.id === to.id) {
                        return (
                          <td
                            key={to.id}
                            style={{ background: "var(--surface-dim)", textAlign: "center" }}
                            aria-label="Same stage"
                          >
                            —
                          </td>
                        );
                      }
                      const cell = matrix.get(matrixKey(from.id, to.id));
                      const asymmetric = isAsymmetric(matrix, from.id, to.id);
                      return (
                        <td
                          key={to.id}
                          style={{
                            padding: 2,
                            background: asymmetric ? "var(--warning-surface, #fff3cd)" : undefined,
                          }}
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            <input
                              className="field selectable"
                              type="number"
                              min={0}
                              max={MAX_MINUTES}
                              step={1}
                              value={cell?.minutesTypical ?? ""}
                              placeholder="—"
                              onChange={(e) => updateCell(from.id, to.id, "minutesTypical", e.target.value)}
                              style={{ width: 48, textAlign: "center", fontSize: 11 }}
                              aria-label={`${from.name} to ${to.name}, typical minutes`}
                            />
                            {showCrowded && (
                              <input
                                className="field selectable"
                                type="number"
                                min={0}
                                max={MAX_MINUTES}
                                step={1}
                                value={cell?.minutesCrowded ?? ""}
                                placeholder="crwd"
                                onChange={(e) => updateCell(from.id, to.id, "minutesCrowded", e.target.value)}
                                style={{ width: 48, textAlign: "center", fontSize: 10, opacity: 0.7 }}
                                aria-label={`${from.name} to ${to.name}, crowded minutes`}
                              />
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 8, display: "flex", gap: 12, fontSize: 11, color: "var(--muted)" }}>
            <span>Empty = unknown (GPS fallback)</span>
            <span>0 = adjacent</span>
            {asymmetricCount > 0 && <span style={{ color: "var(--warning-ink)" }}>■ Asymmetric pair</span>}
          </div>
        </section>
      )}
    </div>
  );
}
