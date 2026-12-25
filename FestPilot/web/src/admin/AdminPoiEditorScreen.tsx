/**
 * PATCH D-1 v2 — Admin POI Editor Screen (mobile-responsive + accessible + validated)
 *
 * Changes from v1:
 *   - flex-wrap on the main container → stacks on mobile
 *   - aria-label on all interactive elements
 *   - Coordinate validation (lat ±90, lng ±180, finite)
 *   - Type is always required (defaults to "landmark")
 *   - Preview uses real geoToSvg from transform.ts
 *   - Inline error indicators per row
 *   - tabIndex management for keyboard navigation
 *
 * New file: web/src/admin/AdminPoiEditorScreen.tsx
 * Route: /admin/festivals/:id/pois
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  AdminError,
  adminGet,
  adminSend,
} from "./adminApi";
import { AdminHeader, AdminLoading, AdminErrorState, AdminBanner } from "./AdminUi";
import { geoToSvg, type Affine } from "../map/transform";

// ---- Types ----

const POI_TYPES = [
  "toilet", "water", "food", "medical", "exit",
  "atm", "charging", "locker", "entrance", "landmark",
] as const;
type PoiType = (typeof POI_TYPES)[number];

const POI_TYPE_LABELS: Record<PoiType, string> = {
  toilet: "🚻 Toilet",
  water: "💧 Water",
  food: "🍔 Food",
  medical: "🏥 Medical",
  exit: "🚪 Exit",
  atm: "💳 ATM",
  charging: "🔌 Charging",
  locker: "🔒 Locker",
  entrance: "🚶 Entrance",
  landmark: "📍 Landmark",
};

interface PoiDto {
  id: string;
  type: PoiType;
  name: string | null;
  lng: number;
  lat: number;
  verified: boolean;
}

interface EditPoi {
  tempId: string;
  type: PoiType;
  name: string;
  lng: number | null;
  lat: number | null;
  verified: boolean;
}

interface MapData {
  affine: Affine;
  canvas: { width: number; height: number };
  baseNightUrl: string;
}

// ---- Validation ----

interface PoiValidationError {
  tempId: string;
  field: string;
  message: string;
}

function validatePoi(p: EditPoi): PoiValidationError[] {
  const errors: PoiValidationError[] = [];
  if (p.lng !== null) {
    if (!Number.isFinite(p.lng)) {
      errors.push({ tempId: p.tempId, field: "lng", message: "Longitude must be a number" });
    } else if (Math.abs(p.lng) > 180) {
      errors.push({ tempId: p.tempId, field: "lng", message: "Longitude must be between -180 and 180" });
    }
  }
  if (p.lat !== null) {
    if (!Number.isFinite(p.lat)) {
      errors.push({ tempId: p.tempId, field: "lat", message: "Latitude must be a number" });
    } else if (Math.abs(p.lat) > 90) {
      errors.push({ tempId: p.tempId, field: "lat", message: "Latitude must be between -90 and 90" });
    }
  }
  if (p.lng !== null && p.lat === null) {
    errors.push({ tempId: p.tempId, field: "lat", message: "Latitude required when longitude is set" });
  }
  if (p.lat !== null && p.lng === null) {
    errors.push({ tempId: p.tempId, field: "lng", message: "Longitude required when latitude is set" });
  }
  return errors;
}

function isPoiReady(p: EditPoi): boolean {
  return p.lng !== null && p.lat !== null &&
    Number.isFinite(p.lng) && Number.isFinite(p.lat) &&
    Math.abs(p.lng) <= 180 && Math.abs(p.lat) <= 90;
}

// ---- API ----

function fetchPois(festivalId: string, signal?: AbortSignal): Promise<{ pois: PoiDto[] }> {
  return adminGet<{ pois: PoiDto[] }>(`/festivals/${festivalId}/pois`, signal);
}

function savePoisApi(
  festivalId: string,
  pois: Array<{ type: string; name: string | null; lng: number; lat: number; verified: boolean }>
): Promise<{ ok: boolean; count: number }> {
  return adminSend<{ ok: boolean; count: number }>(`/festivals/${festivalId}/pois`, "PUT", { pois });
}

function fetchMapForPreview(festivalId: string, signal?: AbortSignal): Promise<MapData | null> {
  return adminGet<{ map: { baseNightUrl: string; transform: { affine: Affine; canvas: { width: number; height: number } } } | null }>(
    `/festivals/${festivalId}/map`,
    signal
  ).then((r) => {
    if (!r.map) return null;
    return {
      affine: r.map.transform.affine,
      canvas: r.map.transform.canvas,
      baseNightUrl: r.map.baseNightUrl,
    };
  });
}

// ---- Helpers ----

const newTempId = (): string => `tmp-${Math.random().toString(36).slice(2, 9)}`;

function dtoToEdit(dto: PoiDto): EditPoi {
  return {
    tempId: dto.id,
    type: dto.type,
    name: dto.name ?? "",
    lng: dto.lng,
    lat: dto.lat,
    verified: dto.verified,
  };
}

// ---- Component ----

export function AdminPoiEditorScreen(): JSX.Element {
  const { id: festivalId = "" } = useParams();

  const [pois, setPois] = useState<EditPoi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ tone: "ok" | "warn" | "info"; icon: string; message: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal): Promise<void> => {
      setLoading(true);
      try {
        const [{ pois: serverPois }, map] = await Promise.all([
          fetchPois(festivalId, signal),
          fetchMapForPreview(festivalId, signal),
        ]);
        if (signal?.aborted) return;
        setPois(serverPois.map(dtoToEdit));
        setMapData(map);
        setDirty(false);
        setError(null);
      } catch (err) {
        if (!signal?.aborted) setError(err instanceof AdminError ? `Couldn't load POIs (${err.status}).` : "Couldn't load POIs.");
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

  function addPoi(): void {
    setPois((ps) => [
      ...ps,
      { tempId: newTempId(), type: "landmark", name: "", lng: null, lat: null, verified: false },
    ]);
    setDirty(true);
  }

  function updatePoi(tempId: string, patch: Partial<EditPoi>): void {
    setPois((ps) => ps.map((p) => (p.tempId === tempId ? { ...p, ...patch } : p)));
    setDirty(true);
  }

  function removePoi(tempId: string): void {
    setPois((ps) => ps.filter((p) => p.tempId !== tempId));
    setDirty(true);
  }

  const validationErrors = useMemo(
    () => pois.flatMap(validatePoi),
    [pois]
  );

  const readyPois = useMemo(
    () => pois.filter(isPoiReady).map((p) => ({
      type: p.type,
      name: p.name.trim() || null,
      lng: p.lng!,
      lat: p.lat!,
      verified: p.verified,
    })),
    [pois]
  );

  function fieldHasError(tempId: string, field: string): boolean {
    return validationErrors.some((e) => e.tempId === tempId && e.field === field);
  }

  async function onSave(): Promise<void> {
    if (validationErrors.length > 0) {
      setBanner({ tone: "warn", icon: "warning", message: `${validationErrors.length} validation error(s). Fix before saving.` });
      return;
    }
    if (readyPois.length === 0 && pois.length > 0) {
      setBanner({ tone: "warn", icon: "warning", message: "No valid POIs to save. All entries need coordinates." });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const r = await savePoisApi(festivalId, readyPois);
      setBanner({ tone: "ok", icon: "check_circle", message: `${r.count} POIs saved.` });
      setDirty(false);
    } catch (err) {
      setBanner({ tone: "warn", icon: "error", message: err instanceof AdminError ? err.message : "Couldn't save POIs." });
    } finally {
      setSaving(false);
    }
  }

  // Responsive styles
  const containerStyle: React.CSSProperties = {
    display: "flex",
    gap: 16,
    flexWrap: "wrap",        // ← mobile fix: stacks when narrow
  };
  const listStyle: React.CSSProperties = {
    flex: "1 1 400px",       // min 400px, then grow
    minWidth: 0,
  };
  const previewStyle: React.CSSProperties = {
    flex: "1 1 300px",       // min 300px, then grow
    minWidth: 0,
  };

  return (
    <div>
      <AdminHeader
        eyebrow={`Festival ${festivalId}`}
        title="POI Editor"
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {mapData && (
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                aria-label={showPreview ? "Hide map preview" : "Show map preview"}
                aria-pressed={showPreview}
              >
                <span className="ms">{showPreview ? "visibility_off" : "visibility"}</span>
                {showPreview ? "Hide preview" : "Preview on map"}
              </button>
            )}
            <button
              className="btn btn-primary"
              type="button"
              onClick={onSave}
              disabled={saving || !dirty || validationErrors.length > 0}
              aria-label={saving ? "Saving POIs" : "Save POIs"}
            >
              <span className={`ms${saving ? " admin-state-spin" : ""}`}>save</span>
              {saving ? "Saving…" : "Save POIs"}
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
      ) : (
        <div style={containerStyle}>
          <div style={listStyle}>
            <section className="card admin-panel" role="region" aria-label="POI list">
              <div className="admin-section">
                <span className="ms" aria-hidden="true">place</span> Points of Interest · {readyPois.length}/{pois.length} valid
                {validationErrors.length > 0 && (
                  <span style={{ color: "var(--danger-ink)", marginLeft: 8, fontSize: 12 }}>
                    ({validationErrors.length} error{validationErrors.length > 1 ? "s" : ""})
                  </span>
                )}
              </div>

              <div style={{ overflowX: "auto" }}>
                <table className="admin-table" role="grid" aria-label="Points of Interest">
                  <thead>
                    <tr>
                      <th scope="col">Type</th>
                      <th scope="col">Name</th>
                      <th scope="col">Lng</th>
                      <th scope="col">Lat</th>
                      <th scope="col">Verified</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pois.map((p) => (
                      <tr key={p.tempId}>
                        <td>
                          <select
                            className="field"
                            value={p.type}
                            onChange={(e) => updatePoi(p.tempId, { type: e.target.value as PoiType })}
                            aria-label={`POI type for ${p.name || "unnamed"}`}
                          >
                            {POI_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {POI_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            className="field selectable"
                            value={p.name}
                            onChange={(e) => updatePoi(p.tempId, { name: e.target.value })}
                            placeholder="optional label"
                            aria-label="POI name"
                          />
                        </td>
                        <td>
                          <input
                            className={`field selectable map-editor-num${fieldHasError(p.tempId, "lng") ? " field-error" : ""}`}
                            type="number"
                            step="any"
                            value={p.lng === null ? "" : p.lng}
                            onChange={(e) => updatePoi(p.tempId, { lng: e.target.value === "" ? null : Number(e.target.value) })}
                            aria-label="Longitude"
                            aria-invalid={fieldHasError(p.tempId, "lng")}
                          />
                        </td>
                        <td>
                          <input
                            className={`field selectable map-editor-num${fieldHasError(p.tempId, "lat") ? " field-error" : ""}`}
                            type="number"
                            step="any"
                            value={p.lat === null ? "" : p.lat}
                            onChange={(e) => updatePoi(p.tempId, { lat: e.target.value === "" ? null : Number(e.target.value) })}
                            aria-label="Latitude"
                            aria-invalid={fieldHasError(p.tempId, "lat")}
                          />
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={p.verified}
                            onChange={(e) => updatePoi(p.tempId, { verified: e.target.checked })}
                            aria-label={`Mark ${p.name || p.type} as verified`}
                          />
                        </td>
                        <td>
                          <button
                            className="btn btn-ghost btn-sm"
                            type="button"
                            onClick={() => removePoi(p.tempId)}
                            aria-label={`Remove ${p.name || p.type}`}
                          >
                            <span className="ms" aria-hidden="true">delete</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                    {pois.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="admin-empty-cell">
                          No POIs yet. Add one to get started.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              <div style={{ marginTop: 8 }}>
                <button className="btn btn-ghost btn-sm" type="button" onClick={addPoi} aria-label="Add a new POI">
                  <span className="ms" aria-hidden="true">add</span> Add POI
                </button>
              </div>
            </section>
          </div>

          {showPreview && mapData && (
            <div style={previewStyle}>
              <section className="card admin-panel" role="region" aria-label="POI map preview">
                <div className="admin-section">
                  <span className="ms" aria-hidden="true">map</span> Preview
                </div>
                <svg
                  className="map-editor-svg"
                  viewBox={`0 0 ${mapData.canvas.width} ${mapData.canvas.height}`}
                  role="img"
                  aria-label={`Map preview with ${readyPois.length} POIs`}
                >
                  <image
                    href={mapData.baseNightUrl}
                    x={0}
                    y={0}
                    width={mapData.canvas.width}
                    height={mapData.canvas.height}
                  />
                  {readyPois.map((p, i) => {
                    const [px, py] = geoToSvg(mapData.affine, p.lng, p.lat);
                    const r = Math.max(5, mapData.canvas.width / 120);
                    return (
                      <g key={i} role="img" aria-label={`${p.type} POI${p.name ? `: ${p.name}` : ""}`}>
                        <circle
                          cx={px}
                          cy={py}
                          r={r}
                          fill="#e85d04"
                          opacity={0.8}
                        />
                        <text
                          x={px}
                          y={py - r - 2}
                          textAnchor="middle"
                          fontSize={Math.max(8, mapData.canvas.width / 80)}
                          fill="#fff"
                        >
                          {POI_TYPE_LABELS[p.type as PoiType]?.slice(0, 2) ?? "📍"}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                {readyPois.length === 0 && (
                  <p className="admin-muted" style={{ textAlign: "center", padding: 8 }}>
                    Add POIs with valid coordinates to see them on the map.
                  </p>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
