// User identity store. Upserts `app_user` from the auth seam and applies profile edits.
// The DB is the source of truth for cross-device identity (groups need it); the anonymous
// token only carries the stable `firebase_uid`.

import { ulid } from "../db/ids";
import type { AuthIdentity } from "../auth";
import type { UserDto } from "./dto";

export interface ProfileInput {
  displayName?: string | null;
  /** Optional email (DEC-060) — PII; stored for admin metrics, never returned in the shared UserDto. */
  email?: string | null;
  avatarColor?: string | null;
  avatarUrl?: string | null;
  locale?: string | null;
}

interface UserRow {
  id: string;
  firebase_uid: string;
  auth_provider: string;
  is_anonymous: number;
  display_name: string | null;
  avatar_url: string | null;
  avatar_color: string | null;
  locale: string | null;
  last_seen_utc: string | null;
}

const SELECT_COLS =
  "id, firebase_uid, auth_provider, is_anonymous, display_name, avatar_url, avatar_color, locale, last_seen_utc";

function toDto(row: UserRow): UserDto {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    avatarColor: row.avatar_color,
    isAnonymous: row.is_anonymous === 1,
    provider: row.auth_provider,
  };
}

// ---------------------------------------------------------------------------
// Module-level auth cache (best-effort for warm Workers isolates).
// Bounded by entry count + TTL. Never leaks unbounded memory.
// ---------------------------------------------------------------------------
const AUTH_CACHE_TTL_MS = 5 * 60_000; // 5 minutes
const AUTH_CACHE_MAX = 500;

interface CachedAuth {
  dto: UserDto;
  lastSeenUtc: string;
  cachedAt: number;
}

const authCache = new Map<string, CachedAuth>();

function getCachedAuth(firebaseUid: string): CachedAuth | null {
  const entry = authCache.get(firebaseUid);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > AUTH_CACHE_TTL_MS) {
    authCache.delete(firebaseUid);
    return null;
  }
  return entry;
}

function setCachedAuth(firebaseUid: string, dto: UserDto, lastSeenUtc: string): void {
  // Evict oldest when at capacity (FIFO — Map insertion order).
  if (authCache.size >= AUTH_CACHE_MAX) {
    const oldest = authCache.keys().next().value;
    if (oldest) authCache.delete(oldest);
  }
  authCache.set(firebaseUid, { dto, lastSeenUtc, cachedAt: Date.now() });
}

/** Invalidate a user's auth cache (call on profile edits, avatar changes, logout). */
export function invalidateAuthCache(firebaseUid: string): void {
  authCache.delete(firebaseUid);
}

/** Visible for testing only. */
export function _authCacheSize(): number {
  return authCache.size;
}

/** Clear the entire auth cache. Called between tests (different in-memory DBs) and on deploy. */
export function _clearAuthCache(): void {
  authCache.clear();
}

// ---------------------------------------------------------------------------
// last_seen_utc throttle: skip the UPDATE if the user was seen within this window.
// Saves ~90% of write operations for high-frequency pollers (presence: 30s, safety: 15s).
// ---------------------------------------------------------------------------
const LAST_SEEN_THROTTLE_MS = 5 * 60_000; // 5 minutes

function isLastSeenFresh(lastSeenUtc: string | null, nowIso: string): boolean {
  if (!lastSeenUtc) return false;
  const lastMs = new Date(lastSeenUtc).getTime();
  const nowMs = new Date(nowIso).getTime();
  return nowMs - lastMs < LAST_SEEN_THROTTLE_MS;
}

async function findByUid(db: D1Database, firebaseUid: string): Promise<UserRow | null> {
  return db
    .prepare(`SELECT ${SELECT_COLS} FROM app_user WHERE firebase_uid = ?`)
    .bind(firebaseUid)
    .first<UserRow>();
}

function hasProfileEdit(profile: ProfileInput | undefined): profile is ProfileInput {
  if (!profile) return false;
  return [profile.displayName, profile.email, profile.avatarColor, profile.avatarUrl, profile.locale].some(
    (v) => v != null
  );
}

/**
 * Resolve the `app_user` for an identity, creating it on first sight (anonymous-first). When a
 * profile is passed, the provided fields are applied (COALESCE — absent fields keep their value).
 * `country` (from `CF-IPCountry`) + `last_seen_utc` are refreshed on every call for admin metrics
 * (DEC-060/057c), never overwriting a known country with null.
 */
export async function ensureUser(
  db: D1Database,
  identity: AuthIdentity,
  nowIso: string,
  profile?: ProfileInput,
  country?: string | null
): Promise<UserDto> {
  // Fast path: warm-isolate cache hit, no profile edit, last_seen still fresh → 0 D1 queries.
  if (!hasProfileEdit(profile)) {
    const cached = getCachedAuth(identity.firebaseUid);
    if (cached && isLastSeenFresh(cached.lastSeenUtc, nowIso)) {
      return cached.dto;
    }
  }

  const existing = await findByUid(db, identity.firebaseUid);

  if (!existing) {
    const id = ulid();
    await db
      .prepare(
        `INSERT INTO app_user
           (id, firebase_uid, auth_provider, is_anonymous, display_name, email, avatar_url, avatar_color, locale, country, last_seen_utc, created_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        identity.firebaseUid,
        identity.provider,
        identity.isAnonymous ? 1 : 0,
        profile?.displayName ?? null,
        profile?.email ?? null,
        profile?.avatarUrl ?? null,
        profile?.avatarColor ?? null,
        profile?.locale ?? null,
        country ?? null,
        nowIso,
        nowIso
      )
      .run();
    const dto = (await findByUid(db, identity.firebaseUid).then((r) => r && toDto(r)))!;
    setCachedAuth(identity.firebaseUid, dto, nowIso);
    return dto;
  }

  if (hasProfileEdit(profile)) {
    invalidateAuthCache(identity.firebaseUid);
    await db
      .prepare(
        `UPDATE app_user SET
           display_name = COALESCE(?, display_name),
           email        = COALESCE(?, email),
           avatar_url   = COALESCE(?, avatar_url),
           avatar_color = COALESCE(?, avatar_color),
           locale       = COALESCE(?, locale),
           country      = COALESCE(?, country),
           last_seen_utc = ?
         WHERE firebase_uid = ?`
      )
      .bind(
        profile.displayName ?? null,
        profile.email ?? null,
        profile.avatarUrl ?? null,
        profile.avatarColor ?? null,
        profile.locale ?? null,
        country ?? null,
        nowIso,
        identity.firebaseUid
      )
      .run();
    const dto = (await findByUid(db, identity.firebaseUid).then((r) => r && toDto(r)))!;
    setCachedAuth(identity.firebaseUid, dto, nowIso);
    return dto;
  }

  // No profile edit: throttle the last_seen UPDATE to avoid write-per-request.
  // With 30s presence polling × N users, this eliminates ~90% of writes.
  if (isLastSeenFresh(existing.last_seen_utc, nowIso)) {
    const dto = toDto(existing);
    setCachedAuth(identity.firebaseUid, dto, existing.last_seen_utc!);
    return dto;
  }

  await db
    .prepare(`UPDATE app_user SET last_seen_utc = ?, country = COALESCE(?, country) WHERE firebase_uid = ?`)
    .bind(nowIso, country ?? null, identity.firebaseUid)
    .run();
  const dto = toDto(existing);
  setCachedAuth(identity.firebaseUid, dto, nowIso);
  return dto;
}

/** Look up a user DTO by internal id (used by the group repos to render members). */
export async function getUserById(db: D1Database, id: string): Promise<UserDto | null> {
  const row = await db.prepare(`SELECT ${SELECT_COLS} FROM app_user WHERE id = ?`).bind(id).first<UserRow>();
  return row ? toDto(row) : null;
}

/**
 * Set or clear the avatar photo URL directly (DEC-059). Unlike the COALESCE path in `ensureUser`,
 * this writes the literal value so passing `null` removes the photo (revert to the color initial).
 * The media route owns the R2 object lifecycle; this only mirrors the pointer onto the user row.
 */
export async function setAvatarUrl(
  db: D1Database,
  firebaseUid: string,
  url: string | null,
  nowIso: string
): Promise<UserDto | null> {
  invalidateAuthCache(firebaseUid);
  await db
    .prepare(`UPDATE app_user SET avatar_url = ?, last_seen_utc = ? WHERE firebase_uid = ?`)
    .bind(url, nowIso, firebaseUid)
    .run();
  const row = await findByUid(db, firebaseUid);
  if (!row) return null;
  const dto = toDto(row);
  setCachedAuth(firebaseUid, dto, nowIso);
  return dto;
}
