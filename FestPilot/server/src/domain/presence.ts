// Coarse presence resolution (Pillar 3b, Phase 5 — DEC-007/008/046). PURE + framework-free so the
// privacy-critical "raw fix -> coarse label" step is exhaustively unit-testable and identical on
// every code path. The server NEVER returns raw lat/lng to clients (DEC-015); this module turns a
// raw point into the only thing a client may ever see: a stage + an honest coarse label, confidence
// and a "between A and B" pair. Distances use the same equirectangular metric as domain/travel.ts
// (accurate at festival scale, ~1 km).

export type CoarseLabel = "at" | "near" | "between" | "none";
export type PresenceConfidence = "high" | "medium" | "low";

export interface StageCoord {
  stageId: string;
  lat: number;
  lng: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** The coarse result — the maximal information a client is ever allowed to receive about presence. */
export interface CoarsePresence {
  stageId: string | null;
  /** The second stage for a "between A and B" reading; null otherwise. */
  betweenStageId: string | null;
  coarseLabel: CoarseLabel;
  confidence: PresenceConfidence;
  /** Distance (m) to the resolved stage — SERVER-SIDE diagnostics only; never sent to clients. */
  meters: number | null;
}

const RAD = Math.PI / 180;

/** Inside this radius of a stage → "at STAGE" (high confidence). */
export const AT_RADIUS_M = 70;
/** Clearly closest to one stage within this range → "near STAGE" (medium). */
export const NEAR_RADIUS_M = 220;
/** No-man's-land between two comparable stages, both within this range → "between A and B" (low). */
export const BETWEEN_MAX_M = 450;
/** Beyond `NEAR_RADIUS_M` but within this → still "near" but only low confidence. */
export const FAR_NEAR_M = 700;
/** A poor GPS fix (accuracy worse than this) caps an "at" reading down to medium confidence. */
export const POOR_ACCURACY_M = 50;

/** Approximate metres between two coordinates (equirectangular — accurate at festival scale). */
export function metersBetween(a: LatLng, b: LatLng): number {
  const k = Math.cos(((a.lat + b.lat) / 2) * RAD);
  const dx = (b.lng - a.lng) * k;
  const dy = b.lat - a.lat;
  return Math.hypot(dx, dy) * 111320;
}

/**
 * Turn a raw fix into a coarse, honest presence reading (UC-22, DEC-007/008).
 *   - within AT_RADIUS of the nearest stage      → "at" (high; medium if the fix is poor)
 *   - clearly closest to one stage (<= NEAR)     → "near" (medium)
 *   - between two comparable stages (<= BETWEEN) → "between A and B" (low)
 *   - still within FAR_NEAR of a stage           → "near" (low)
 *   - otherwise / no stages with coords          → "none"
 * The "second" stage for a between reading is the next-nearest within ~1.5x the nearest distance.
 */
/** Optional per-festival overrides for the presence radius thresholds. */
export interface PresenceRadii {
  atRadiusM?: number;
  nearRadiusM?: number;
  betweenMaxM?: number;
  farNearM?: number;
}

/** Default radii — used when no per-festival overrides are provided. */
export const DEFAULT_RADII: Readonly<Required<PresenceRadii>> = {
  atRadiusM: AT_RADIUS_M,
  nearRadiusM: NEAR_RADIUS_M,
  betweenMaxM: BETWEEN_MAX_M,
  farNearM: FAR_NEAR_M,
} as const;

export function coarsenPresence(
  point: LatLng,
  stages: readonly StageCoord[],
  accuracyMeters?: number | null,
  radiiOverrides?: PresenceRadii | null,
): CoarsePresence {
  const r = {
    at: radiiOverrides?.atRadiusM ?? AT_RADIUS_M,
    near: radiiOverrides?.nearRadiusM ?? NEAR_RADIUS_M,
    between: radiiOverrides?.betweenMaxM ?? BETWEEN_MAX_M,
    farNear: radiiOverrides?.farNearM ?? FAR_NEAR_M,
  };

  if (stages.length === 0) {
    return { stageId: null, betweenStageId: null, coarseLabel: "none", confidence: "low", meters: null };
  }

  const ranked = stages
    .map((s) => ({ s, m: metersBetween(point, s) }))
    .sort((a, b) => a.m - b.m);
  const nearest = ranked[0]!;
  const second = ranked[1];
  const meters = Math.round(nearest.m);

  if (nearest.m <= r.at) {
    const poor = typeof accuracyMeters === "number" && accuracyMeters > POOR_ACCURACY_M;
    return {
      stageId: nearest.s.stageId,
      betweenStageId: null,
      coarseLabel: "at",
      confidence: poor ? "medium" : "high",
      meters,
    };
  }

  // Genuine ambiguity between two comparable stages beats a single "near" reading: if the
  // next-nearest stage is within ~1.5x the nearest distance (and we're not "at" either), it's
  // honest to say "between A and B" rather than implying you're clearly at one of them.
  if (second && nearest.m <= r.between && second.m <= nearest.m * 1.5) {
    return {
      stageId: nearest.s.stageId,
      betweenStageId: second.s.stageId,
      coarseLabel: "between",
      confidence: "low",
      meters,
    };
  }

  if (nearest.m <= r.near) {
    return { stageId: nearest.s.stageId, betweenStageId: null, coarseLabel: "near", confidence: "medium", meters };
  }

  if (nearest.m <= r.farNear) {
    return { stageId: nearest.s.stageId, betweenStageId: null, coarseLabel: "near", confidence: "low", meters };
  }

  return { stageId: null, betweenStageId: null, coarseLabel: "none", confidence: "low", meters };
}

/** A ping kind: ask a stale member to locate, nudge a ghost to share location, or request plan sharing. */
export type PingKind = "locate" | "nudge" | "share_plan";

/** Freshness windows (DEC-008): a GPS fix is trusted ~15 min; a manual/push reply ~45 min. */
export type PresenceSource = "gps" | "manual" | "push_reply";

export const EXPIRY_MINUTES: Record<PresenceSource, number> = {
  gps: 15,
  manual: 45,
  push_reply: 45,
};

/** When a fix from `source` taken at `nowMs` should stop being shown as current. */
export function presenceExpiry(source: PresenceSource, nowMs: number): number {
  return nowMs + EXPIRY_MINUTES[source] * 60_000;
}

/**
 * The exact, consented pin a live sharer exposes to their squad (UC-22, DEC-099). This is the ONE
 * place a coordinate is allowed to leave the server for presence — and only under a strict gate:
 * the member is in `precise + live` (share window still open) AND has a still-fresh fix. The coarse
 * `CoarsePresenceDto` never carries this; it lives in a separate channel so the privacy default
 * stays "stage only".
 */
export interface PrecisePin {
  userId: string;
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  /** When the precise SHARE window auto-expires (server-hard TTL — `share_until`). */
  expiresAtUtc: string;
  /** Freshness deadline of this specific coordinate. */
  fixExpiresAtUtc: string;
  /** When the underlying fix was taken (drives the "exact · 2m ago" honesty clause). */
  updatedAtUtc: string;
  ageSeconds: number;
}

/** The fields the precise gate needs from a presence roster row (lat/lng are server-only inputs). */
export interface PreciseInput {
  userId: string;
  shareLocation: string;
  shareUntil: string | null;
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  /** When the underlying fix was taken (presence.updated_at_utc). */
  updatedAt: string | null;
  /** The FIX freshness expiry (presence.expires_at_utc) — distinct from the precise window. */
  fixExpiresAt: string | null;
}

/**
 * Decide whether a member exposes an exact pin to the squad right now (DEC-099). Returns a pin ONLY
 * when the member is in `precise + live` (the share window is still open) AND has a still-fresh fix
 * with coordinates. A live window with a stale/absent fix yields null — the squad then sees the
 * coarse stage pin (honest) instead of a misleading old "exact" dot. Pure so the privacy/safety gate
 * is exhaustively unit-testable.
 */
export function precisePinOf(input: PreciseInput, nowMs: number): PrecisePin | null {
  if (input.shareLocation !== "live_until" || !input.shareUntil) return null;
  if (Date.parse(input.shareUntil) <= nowMs) return null; // precise window lapsed
  if (input.lat == null || input.lng == null || !input.updatedAt) return null;
  if (!input.fixExpiresAt || Date.parse(input.fixExpiresAt) <= nowMs) return null; // stale fix
  return {
    userId: input.userId,
    lat: input.lat,
    lng: input.lng,
    accuracyMeters: input.accuracyMeters,
    expiresAtUtc: input.shareUntil,
    fixExpiresAtUtc: input.fixExpiresAt,
    updatedAtUtc: input.updatedAt,
    ageSeconds: Math.max(0, Math.round((nowMs - Date.parse(input.updatedAt)) / 1000)),
  };
}
