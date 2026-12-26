/**
 * The georeferenced map view: the generated illustration (SVG → slim WebP base) as a pan/zoom
 * layer, with everything interactive drawn as a separate vector overlay placed through the exported
 * affine (DEC-030). Stages are crisp, screen-stable, tappable markers — never baked into the raster
 * (DEC-050) — and tapping one opens an info sheet (now-playing + next from the lineup). Day/night
 * palettes (DEC-034 §11.5) and coarse, privacy-safe labels (DEC-015).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { useNavigate } from "react-router-dom";
import { geoToSvg, type MapTransform, type StageGeo } from "./transform";
// mapBaseUrl is no longer used here — base raster URLs come from the DTO directly (MAP-STAGE-SOURCES §B.6).
import { useAppearance } from "../app/settings";
import { usePanZoom } from "./usePanZoom";
import { maxScaleForBase, NO_INSETS, type Insets } from "./panClamp";
import { coarsePresencePins, isOutsideVenue } from "./presencePins";
import { useDeviceLocation } from "./useDeviceLocation";
import { poiMeta } from "./poiMeta";
import { useMyGroups } from "../data/groups";
import { useGroupPresence } from "../data/presence";
import { useLineup } from "../data/useLineup";
import { usePois } from "../data/usePois";
import type { PoiDto, PoiType } from "../data/types";
import { imageByActKey, toPlannableSets } from "../domain/lineup";
import { setsAtStage, stageProgrammeAt } from "../domain/stageProgramme";
import { PresenceAvatar, ago, presenceLine, sortRoster } from "../routes/presence/presenceUi";
import { stageColor, timeInZone } from "../lib/format";
import { useT, type MessageKey } from "../i18n";
import { ArtistPhoto } from "../ui/ArtistPhoto";
import { PHOTO_WIDTH } from "../lib/photo";

interface Props {
  festivalId?: string;
}

/** Localized label key per amenity type (icons/colors stay in {@link poiMeta}). */
const POI_LABEL_KEY: Record<PoiType, MessageKey> = {
  toilet: "map.poiToilet",
  water: "map.poiWater",
  food: "map.poiFood",
  medical: "map.poiMedical",
  exit: "map.poiExit",
  atm: "map.poiAtm",
  charging: "map.poiCharging",
  locker: "map.poiLocker",
  entrance: "map.poiEntrance",
  landmark: "map.poiLandmark",
};

/** A small 5-point star, centred at the origin — the stage medallion glyph. */
function starPath(r: number, rin: number, n = 5): string {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 === 0 ? r : rin;
    const a = (Math.PI / n) * i - Math.PI / 2;
    d += (i === 0 ? "M" : "L") + (Math.cos(a) * rad).toFixed(2) + "," + (Math.sin(a) * rad).toFixed(2);
  }
  return d + "Z";
}
const STAR = starPath(3.4, 1.5);
const hhmm = (ms: number, tz: string): string => timeInZone(new Date(ms).toISOString(), tz);

// Glass stage label geometry (DEC-076). The pill is sized in world px (it scales with the marker via
// `pinScale`, so it stays screen-stable). Oswald is condensed (~0.6em/char); the medallion gap + a
// right pad keep the name from ever clipping. Text sits to the right of the medallion at the origin.
const STAGE_LABEL_FS = 11;
const STAGE_LABEL_TEXT_X = 12;
const STAGE_LABEL_PILL_X = -3;
function stageLabelWidth(name: string): number {
  return STAGE_LABEL_TEXT_X - STAGE_LABEL_PILL_X + name.length * (STAGE_LABEL_FS * 0.6) + 8;
}

/**
 * Measure the in-canvas chrome (top bar + bottom sheet) so the pan/zoom can treat the
 * viewport minus that chrome as the safe rect (R2.1, §6 #6). Callback refs let us re-measure
 * when the elements mount and a ResizeObserver tracks the sheet growing with the roster.
 */
function useMeasuredInsets(top: HTMLElement | null, bottom: HTMLElement | null): Insets {
  const [insets, setInsets] = useState<Insets>(NO_INSETS);
  useEffect(() => {
    const measure = (): void =>
      setInsets({ top: top?.offsetHeight ?? 0, right: 0, bottom: bottom?.offsetHeight ?? 0, left: 0 });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    if (top) ro.observe(top);
    if (bottom) ro.observe(bottom);
    return () => ro.disconnect();
  }, [top, bottom]);
  return insets;
}

export function MapView({ festivalId }: Props): JSX.Element {
  // A new edition owns a new map session, so previously loaded art, selection,
  // pan/zoom and POIs cannot render even one frame on the new edition.
  return <EditionMapView key={festivalId ?? "no-edition"} festivalId={festivalId} />;
}

function EditionMapView({ festivalId }: Props): JSX.Element {
  const navigate = useNavigate();
  const tr = useT();
  const [t, setT] = useState<MapTransform | null>(null);
  const [baseNightUrl, setBaseNightUrl] = useState("");
  const [baseDayUrl, setBaseDayUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [outsideDismissed, setOutsideDismissed] = useState(() => sessionStorage.getItem("map-outside-dismissed") === "1");
  const { mode, setMode, palette } = useAppearance();
  const { lineup } = useLineup(festivalId);
  const poiLabel = (type: PoiType): string => tr(POI_LABEL_KEY[type]);
  const modeLabel = (m: "auto" | "day" | "night"): string =>
    m === "auto" ? tr("appearance.auto") : m === "day" ? tr("appearance.day") : tr("appearance.night");

  // Real coarse presence (DEC-058): the active squad's roster — never invented friends. The map tab
  // isn't squad-scoped, so V1 follows the first squad (R9 adds a switcher); no squad ⇒ honest empty.
  const { groups } = useMyGroups();
  const activeGroup = festivalId ? groups.find((g) => g.festivalId === festivalId) ?? null : null;
  const { presence } = useGroupPresence(activeGroup?.id);
  const roster = useMemo(() => sortRoster(presence?.members ?? []), [presence]);
  // Display-only device fix for the "you are here" dot + the out-of-venue decision (DEC-051).
  const device = useDeviceLocation();

  useEffect(() => {
    if (!festivalId) {
      setMapUnavailable(true);
      setT(null);
      setBaseNightUrl("");
      setBaseDayUrl("");
      return;
    }
    const ac = new AbortController();
    setMapUnavailable(false);
    setError(null);
    setT(null);
    setBaseNightUrl("");
    setBaseDayUrl("");

    // API-first: D1 has the authoritative transform (13 stages for Belgium rev5).
    // Static files are a legacy build artefact (10 stages); they use venue-slug naming
    // so they can't be resolved by ULID. Static fallback only works when the ULID
    // matches a file on disk — otherwise the user sees the network error honestly.
    const API_BASE = import.meta.env.VITE_API_URL ?? "";
    fetch(`${API_BASE}/api/festivals/${festivalId}/map`, { signal: ac.signal })
      .then((r) => {
        if (r.status === 404) {
          if (!ac.signal.aborted) setMapUnavailable(true);
          return null;
        }
        if (!r.ok) return Promise.reject(new Error(`map API ${r.status}`));
        return r.json();
      })
      .then((dto) => {
        if (!dto || ac.signal.aborted) return;
        if (dto.festivalId !== festivalId || !dto.transform) throw new Error("invalid map edition");
        const mapT: MapTransform = dto.transform;
        setT(mapT);
        setBaseNightUrl(dto.baseNightUrl ?? "");
        setBaseDayUrl(dto.baseDayUrl ?? "");
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        // API failed — show honest error with retry, not silent stale data.
        // Static fallback is unreliable: file names use venue-slugs, not ULIDs,
        // and even if found the revision may differ from D1 (P2-4 audit gap).
        setError(String(err.message ?? err));
      });
    return () => ac.abort();
  }, [festivalId, retryKey]);

  // A slow clock so "now playing" stays honest while the map is open.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const cw = t?.canvas.width ?? 1000;
  const ch = t?.canvas.height ?? 1000;
  const [topEl, setTopEl] = useState<HTMLElement | null>(null);
  const [sheetEl, setSheetEl] = useState<HTMLElement | null>(null);
  const insets = useMeasuredInsets(topEl, sheetEl);

  // Draggable friends-sheet: peek (small) → half → full
  const SHEET_PEEK = 72;
  const SHEET_HALF = 0.38;
  const SHEET_FULL = 0.82;
  const [sheetH, setSheetH] = useState(() => SHEET_PEEK);
  const [sheetSnapping, setSheetSnapping] = useState(true);
  const sheetDragging = useRef(false);
  const sheetStartY = useRef(0);
  const sheetStartH = useRef(0);

  const onSheetDragStart = useCallback((clientY: number) => {
    setSheetSnapping(false);
    sheetDragging.current = true;
    sheetStartY.current = clientY;
    sheetStartH.current = sheetH;
  }, [sheetH]);
  const onSheetDragMove = useCallback((clientY: number) => {
    if (!sheetDragging.current) return;
    const delta = sheetStartY.current - clientY;
    const maxH = window.innerHeight * SHEET_FULL;
    setSheetH(Math.max(SHEET_PEEK, Math.min(maxH, sheetStartH.current + delta)));
  }, []);
  const onSheetDragEnd = useCallback(() => {
    if (!sheetDragging.current) return;
    sheetDragging.current = false;
    setSheetSnapping(true);
    const ratio = sheetH / window.innerHeight;
    if (ratio > 0.6) setSheetH(window.innerHeight * SHEET_FULL);
    else if (ratio > 0.2) setSheetH(window.innerHeight * SHEET_HALF);
    else setSheetH(SHEET_PEEK);
  }, [sheetH]);

  const sheetTouchHandlers = useMemo(() => ({
    onTouchStart: (e: React.TouchEvent) => onSheetDragStart(e.touches[0]!.clientY),
    onTouchMove: (e: React.TouchEvent) => { if (sheetDragging.current) onSheetDragMove(e.touches[0]!.clientY); },
    onTouchEnd: () => onSheetDragEnd(),
  }), [onSheetDragStart, onSheetDragMove, onSheetDragEnd]);
  // Progressive base (DEC-075): the raster swaps in on load; its real pixel width sets the *honest*
  // zoom ceiling so deep zoom never out-runs the art into a blurry mush (D01). 0 ⇒ not loaded yet.
  const [baseNaturalW, setBaseNaturalW] = useState(0);
  const maxScale = maxScaleForBase(baseNaturalW, cw);
  const { ref, view, recenter, handlers } = usePanZoom(cw, ch, insets, maxScale);

  const sets = useMemo(
    () => (lineup ? toPlannableSets(lineup.performances, lineup.stages) : []),
    [lineup],
  );
  const photoByKey = useMemo(() => imageByActKey(lineup?.performances ?? []), [lineup]);
  const timeZone = lineup?.festival.timezone ?? "UTC";
  const festivalEnded = useMemo(() => {
    if (!sets.length) return false;
    const lastEnd = Math.max(...sets.map((s) => s.endMs));
    return lastEnd > 0 && lastEnd < nowMs;
  }, [sets, nowMs]);

  // Amenities (DEC-065): toilets/water/food/medical/exits dropped through the same affine as stages.
  // Keyed by the festival ULID like the travel matrix, so onboarded festivals show their POIs too.
  const pois = usePois(festivalId);
  const poiTypesPresent = useMemo(() => {
    const seen = new Set<PoiType>();
    for (const p of pois) seen.add(p.type);
    return [...seen];
  }, [pois]);
  // Hidden types (filter chips toggle membership); empty = show every amenity.
  const [hiddenPoiTypes, setHiddenPoiTypes] = useState<Set<PoiType>>(() => new Set());
  const visiblePois = useMemo(() => pois.filter((p) => !hiddenPoiTypes.has(p.type)), [pois, hiddenPoiTypes]);
  const togglePoiType = (type: PoiType): void =>
    setHiddenPoiTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  // Spoiler toggle: stages marked `isSpoiler` only show their real icon when user opts in.
  const [spoilersRevealed, setSpoilersRevealed] = useState(
    () => localStorage.getItem("fp.map.spoilers") === "1"
  );
  const toggleSpoilers = (): void => {
    setSpoilersRevealed((prev) => {
      const next = !prev;
      localStorage.setItem("fp.map.spoilers", next ? "1" : "0");
      return next;
    });
  };
  const stagesWithIcons = useMemo(
    () => t?.stages.filter((s) => s.iconUrl && s.iconLng != null && s.iconLat != null) ?? [],
    [t]
  );
  const hasSpoilerStages = useMemo(
    () => stagesWithIcons.some((s) => s.isSpoiler),
    [stagesWithIcons]
  );

  const [openStage, setOpenStage] = useState<StageGeo | null>(null);
  const [openPoi, setOpenPoi] = useState<PoiDto | null>(null);
  // Open on tap, but ignore the click that ends a pan-drag (release far from where it started).
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const isTap = (e: React.MouseEvent): boolean => {
    const d = downAt.current;
    return !d || Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8;
  };
  const markDown = (e: React.PointerEvent): void => {
    downAt.current = { x: e.clientX, y: e.clientY };
  };
  const stageTap = (s: StageGeo) => ({
    onPointerDown: markDown,
    onClick: (e: React.MouseEvent) => {
      if (isTap(e)) {
        setOpenPoi(null);
        setOpenStage(s);
      }
    },
  });
  const poiTap = (p: PoiDto) => ({
    onPointerDown: markDown,
    onClick: (e: React.MouseEvent) => {
      if (isTap(e)) {
        setOpenStage(null);
        setOpenPoi(p);
      }
    },
  });

  const inv = 1 / view.scale; // keep markers a constant screen size at any zoom
  const pinScale = Math.min(inv, 1.6); // …but don't let them balloon when zoomed all the way out
  // Minimum hit circle radius for ≥44px viewport at ANY zoom level (WCAG AAA).
  // The cap on pinScale (1.6) keeps visual markers compact at extreme zoom-out,
  // but the invisible hit circle compensates so touch targets stay accessible.
  const hitR = Math.max(22, 22 / (pinScale * view.scale));

  if (mapUnavailable) {
    return (
      <div className="map-msg" data-testid="map-unavailable">
        <span className="ms" style={{ fontSize: 48, color: "var(--muted)", display: "block", marginBottom: 12 }}>map</span>
        <strong>{tr("map.unavailable")}</strong>
        <p style={{ color: "var(--muted)", marginTop: 8 }}>{tr("map.unavailableHint")}</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="map-msg" data-testid="map-error">
        {tr("map.loadError", { error })}
        <button
          type="button"
          className="btn-ghost"
          style={{ marginTop: 12 }}
          onClick={() => { setError(null); setT(null); setRetryKey((k) => k + 1); }}
        >
          {tr("map.retryLoad")}
        </button>
      </div>
    );
  }
  if (!t) return <div className="map-msg">{tr("map.loading")}</div>;

  // Slim pre-rendered raster base (DEC-040), now label-free (DEC-050); the interactive layer below
  // is a separate vector overlay so stage names/markers stay crisp and tappable at any zoom.
  // Base raster URL comes directly from the DTO (D1 canonical, MAP-STAGE-SOURCES §B.6).
  // Never derived from assetSlug — that slug ≠ the actual filename on Pages.
  const base = palette === "day" ? (baseDayUrl || baseNightUrl) : (baseNightUrl || baseDayUrl);
  if (!base) return <div className="map-msg" data-testid="map-unavailable"><strong>{tr("map.unavailable")}</strong><p>{tr("map.unavailableHint")}</p></div>;
  const openProgramme = openStage ? stageProgrammeAt(sets, openStage.name, nowMs) : null;
  const openAtStage = openStage ? setsAtStage(sets, openStage.name) : [];

  // Out-of-venue (DEC-051): a device fix beyond the bbox can't sit on the art → show an honest state
  // and a "show festival map" button instead of a black void; only then is "me" a precise dot.
  const outside = device.coords ? isOutsideVenue(t.bbox, device.coords.lng, device.coords.lat) : false;
  const hasPreciseMe = !!device.coords && !outside;
  // Squad pins: precise+live members land on their exact consented coordinate (DEC-099), everyone
  // else stays stage-anchored (coarse). Drop "you" when the device precise dot is shown.
  const pins = coarsePresencePins(
    t,
    hasPreciseMe ? roster.filter((m) => !m.isYou) : roster,
    presence?.precise
  );

  return (
    <div className="map">
      <div className="viewport" ref={ref} {...handlers}>
        <div
          className="world"
          style={{
            width: cw,
            height: ch,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <img
            key={base}
            className={`base${baseNaturalW > 0 ? " is-loaded" : ""}`}
            src={base}
            width={cw}
            height={ch}
            alt={`${t.venue} map`}
            draggable={false}
            onLoad={(e) => setBaseNaturalW(e.currentTarget.naturalWidth || 1)}
            onError={() => { setBaseNaturalW(0); setError(tr("map.baseUnavailable")); }}
          />
          <svg className="overlay" viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch}>
            {stagesWithIcons.map((s) => {
              const show = !s.isSpoiler || spoilersRevealed;
              if (!show) return null;
              const [ix, iy] = geoToSvg(t.affine, s.iconLng!, s.iconLat!);
              const baseSize = cw * 0.12;
              const size = baseSize * (s.iconScale ?? 1);
              return (
                <image
                  key={`icon-${s.name}`}
                  className="stage-icon-iso"
                  href={s.iconUrl!}
                  x={ix - size / 2}
                  y={iy - size / 2}
                  width={size}
                  height={size}
                  opacity={0.92}
                  style={{ pointerEvents: "none" }}
                />
              );
            })}

            {visiblePois.map((p) => {
              const [x, y] = geoToSvg(t.affine, p.lng, p.lat);
              const meta = poiMeta(p.type);
              const label = poiLabel(p.type);
              const selected = openPoi?.id === p.id;
              return (
                <g
                  key={p.id}
                  className={`poi-pin${selected ? " is-open" : ""}`}
                  transform={`translate(${x},${y}) scale(${pinScale})`}
                  role="button"
                  tabIndex={0}
                  aria-label={p.name ? `${label}: ${p.name}` : label}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenStage(null);
                      setOpenPoi(p);
                    }
                  }}
                  {...poiTap(p)}
                >
                  {/* Invisible hit circle — radius guarantees ≥44px viewport at any zoom (UX-02). */}
                  <circle r={hitR} fill="transparent" stroke="none" />
                  <ellipse className="poi-pin-shadow" cx="0" cy="2.6" rx="4.4" ry="1.6" />
                  <circle className="poi-pin-disc" r="5.2" style={{ fill: meta.color }} />
                  <text className="poi-pin-glyph" y="2.1" textAnchor="middle">{meta.glyph}</text>
                </g>
              );
            })}

            {t.stages.map((s) => {
              const [x, y] = geoToSvg(t.affine, s.lng, s.lat);
              const live = stageProgrammeAt(sets, s.name, nowMs).now;
              const selected = openStage?.name === s.name;
              const color = stageColor(s.name);
              const labelW = stageLabelWidth(s.name);
              const flipLeft = x + labelW * pinScale > cw - 10;
              return (
                <g
                  key={s.name}
                  className={`stage-pin${selected ? " is-open" : ""}${live ? " is-live" : ""}`}
                  transform={`translate(${x},${y}) scale(${pinScale})`}
                  role="button"
                  tabIndex={0}
                  aria-label={live ? tr("map.stageLive", { stage: s.name, name: live.label }) : s.name}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenPoi(null);
                      setOpenStage(s);
                    }
                  }}
                  {...stageTap(s)}
                >
                  {/* Invisible hit circle — radius guarantees ≥44px viewport at any zoom (UX-02). */}
                  <circle r={hitR} fill="transparent" stroke="none" />
                  {/* Amber-Glass label pill (DEC-076). Flips left when near right canvas edge (UX-02). */}
                  <rect
                    className="stage-label-bg"
                    x={flipLeft ? -(labelW + 3) : STAGE_LABEL_PILL_X}
                    y="-7.5"
                    width={labelW}
                    height="15"
                    rx="7.5"
                  />
                  <text className="stage-label-text" x={flipLeft ? -(labelW - STAGE_LABEL_TEXT_X + 8) : STAGE_LABEL_TEXT_X} y="3.3">{s.name}</text>
                  {/* Clean medallion: soft shadow, glass ring, stage-colour disc, small star. */}
                  <ellipse className="stage-pin-shadow" cx="0" cy="3.4" rx="6.6" ry="2.3" />
                  <circle className="stage-pin-ring" r="7.4" />
                  <circle className="stage-pin-disc" r="6" style={{ fill: color }} />
                  <path className="stage-pin-star" d={STAR} />
                  {live && <circle className="stage-pin-live" cx="5.9" cy="-5.9" r="2.6" />}
                </g>
              );
            })}

            {pins.map((p) => (
              <g
                key={p.id}
                transform={`translate(${p.x},${p.y}) scale(${pinScale})`}
                className={`pres-pin${p.live ? " is-live" : ""}${p.isYou ? " is-you" : ""}`}
              >
                {p.live && <circle className="pres-ring pulse" r="9" />}
                <circle className="pres-disc" r="8.5" style={{ fill: p.color }} />
                <text className="pres-initials" y="3" textAnchor="middle" style={{ fill: p.darkText ? "#0F0D09" : "#fff" }}>
                  {p.initials}
                </text>
                <text className="lbl name pres-name" y="-12" textAnchor="middle">{p.name}</text>
              </g>
            ))}

            {hasPreciseMe && (() => {
              const [x, y] = geoToSvg(t.affine, device.coords!.lng, device.coords!.lat);
              return (
                <g transform={`translate(${x},${y}) scale(${pinScale})`}>
                  <circle className="me-acc pulse" r="9" />
                  <circle className="me" r="6.5" />
                  <text y="-12" textAnchor="middle" className="lbl name me-lbl">{tr("map.you")}</text>
                </g>
              );
            })()}
          </svg>
        </div>
      </div>

      <header className="topbar" ref={setTopEl}>
        <div className="title">
          <strong>{t.venue}</strong>
          <span>
            {(() => {
              const mapped = t.stages.length;
              const total = lineup?.stages?.length ?? mapped;
              if (total > mapped) return tr("map.stagesMapped", { mapped, total });
              const anyLive = sets.some((s) => s.startMs <= nowMs && s.endMs > nowMs);
              return anyLive ? tr("map.stagesLive", { count: mapped }) : tr("map.stagesCount", { count: mapped });
            })()}
          </span>
        </div>
        <div className="seg">
          {(["auto", "day", "night"] as const).map((m) => (
            <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
              {modeLabel(m)}
            </button>
          ))}
        </div>
      </header>

      <button className="recenter" onClick={recenter} title={tr("map.recenter")}>⤢</button>

      {poiTypesPresent.length > 0 && (
        <div className="poi-legend" role="group" aria-label={tr("map.amenities")}>
          {poiTypesPresent.map((type) => {
            const meta = poiMeta(type);
            const off = hiddenPoiTypes.has(type);
            return (
              <button
                key={type}
                type="button"
                className={`poi-chip${off ? " is-off" : ""}`}
                aria-pressed={!off}
                onClick={() => togglePoiType(type)}
              >
                <span aria-hidden="true">{meta.glyph}</span>
                {poiLabel(type)}
              </button>
            );
          })}
        </div>
      )}

      {hasSpoilerStages && (
        <button
          type="button"
          className={`spoiler-toggle${spoilersRevealed ? " is-revealed" : ""}`}
          onClick={toggleSpoilers}
          title={spoilersRevealed ? tr("map.hideSpoilers") : tr("map.revealSpoilers")}
        >
          <span className="ms">{spoilersRevealed ? "visibility" : "visibility_off"}</span>
          {spoilersRevealed ? tr("map.hideSpoilers") : tr("map.revealSpoilers")}
        </button>
      )}

      {outside && !outsideDismissed && (
        <div className="map-outside glass" role="status">
          <span className="ms" aria-hidden="true">location_off</span>
          <div className="map-outside-main">
            <strong>{tr("map.outsideTitle")}</strong>
            <span>{tr("map.outsideMsg")}</span>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => { recenter(); setOutsideDismissed(true); sessionStorage.setItem("map-outside-dismissed", "1"); }}>{tr("map.showFestivalMap")}</button>
        </div>
      )}

      {openPoi && (() => {
        const meta = poiMeta(openPoi.type);
        const label = poiLabel(openPoi.type);
        return (
          <section className="stage-sheet poi-sheet" role="dialog" aria-label={tr("map.poiInfo", { label })}>
            <header className="stage-sheet-head">
              <span className="poi-sheet-glyph" style={{ background: meta.color }} aria-hidden="true">{meta.glyph}</span>
              <h3>{openPoi.name ?? label}</h3>
              <button className="stage-sheet-close" aria-label={tr("map.close")} onClick={() => setOpenPoi(null)}>✕</button>
            </header>
            <div className="poi-sheet-body">
              <span className="pill">{label}</span>
              {openPoi.verified && <span className="pill ok">✓ {tr("map.verified")}</span>}
            </div>
          </section>
        );
      })()}

      {openStage && (
        <section className="stage-sheet" role="dialog" aria-label={tr("map.poiInfo", { label: openStage.name })}>
          <header className="stage-sheet-head">
            <span className="stage-sheet-dot" style={{ background: stageColor(openStage.name) }} />
            <h3>{openStage.name}</h3>
            <button className="stage-sheet-close" aria-label={tr("map.close")} onClick={() => setOpenStage(null)}>✕</button>
          </header>
          <div className="stage-sheet-now">
            {openProgramme?.now ? (
              <>
                <ArtistPhoto
                  src={photoByKey.get(openProgramme.now.actKey) ?? null}
                  name={openProgramme.now.label}
                  width={PHOTO_WIDTH.list}
                  className="stage-sheet-photo"
                />
                <span className="pill pill-live">● {tr("map.now")}</span>
                <b>{openProgramme.now.label}</b>
                <em>{hhmm(openProgramme.now.startMs, timeZone)}–{hhmm(openProgramme.now.endMs, timeZone)}</em>
              </>
            ) : (
              <span className="muted">
                {festivalEnded
                  ? tr("map.nothingNowEnded")
                  : openAtStage.length ? tr("map.nothingNow") : tr("map.noSetsHere")}
              </span>
            )}
          </div>
          {openProgramme?.next && (
            <div className="stage-sheet-next">
              <ArtistPhoto
                src={photoByKey.get(openProgramme.next.actKey) ?? null}
                name={openProgramme.next.label}
                width={PHOTO_WIDTH.avatar}
                className="stage-sheet-photo sm"
              />
              <span className="label">{tr("map.next")}</span>
              <b>{openProgramme.next.label}</b>
              <em>{hhmm(openProgramme.next.startMs, timeZone)}</em>
            </div>
          )}
        </section>
      )}

      <section
        className={`friends-sheet${sheetSnapping ? " snapping" : ""}`}
        ref={setSheetEl}
        style={{ height: sheetH }}
        {...sheetTouchHandlers}
      >
        <div className="friends-sheet-handle"><span className="friends-sheet-grip" /></div>
        <h3>{activeGroup?.name ?? tr("map.yourSquad")}</h3>
        {!activeGroup ? (
          festivalEnded ? (
            <div className="map-empty">
              <p>{tr("map.squadEnded")}</p>
              <button className="btn btn-primary btn-sm" onClick={() => navigate("/lineup")}>{tr("map.squadEndedBtn")}</button>
            </div>
          ) : (
            <div className="map-empty">
              <p>{tr("map.joinToSee")}</p>
              <button className="btn btn-primary btn-sm" onClick={() => navigate("/squad")}>{tr("map.findYourSquad")}</button>
            </div>
          )
        ) : roster.length === 0 ? (
          <div className="map-empty"><p>{tr("map.noOneSharing")}</p></div>
        ) : (
          <ul className="map-roster">
            {roster.map((m) => {
              const line = presenceLine(m, tr);
              return (
                <li key={m.userId} className={line.muted ? "muted" : ""}>
                  <PresenceAvatar name={m.displayName} color={m.avatarColor} live={m.live} size={32} />
                  <div className="map-roster-main">
                    <b>{m.displayName ?? tr("common.guest")}{m.isYou && <span className="you"> · {tr("common.you")}</span>}</b>
                    <span className="map-roster-line">{line.text}{line.sub ? ` · ${line.sub}` : ""}</span>
                  </div>
                  {!line.muted && m.presence && <em>{ago(m.presence.ageSeconds, tr)}</em>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p className="map-attribution">{t.source}</p>
    </div>
  );
}
