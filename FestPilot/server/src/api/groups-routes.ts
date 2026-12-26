// Group routes (Pillar 3a — UC-16/17). Mounted at /api/groups. Every route is authenticated
// through the same seam as /api/me (anonymous-first; DEC-024/042) — the caller is ensured into
// an `app_user` before any group operation, so membership rows always reference a real user.
//
// ETag/304 policy: auth + membership are ALWAYS evaluated per request (revocation immediate).
// Cache-Control: private, no-store prevents browsers from serving stale data across accounts.
// ETag is a weak hash of the response body — 304 saves bandwidth when data unchanged.

import { Hono } from "hono";
import type { Context } from "hono";
import type { Env } from "../env";
import { getUserFromRequest, parseAuthIdentity } from "../auth";
import { ensureUser } from "./users";
import { etagMatches } from "./etagUtil";
import type { UserDto } from "./dto";
import {
  bumpGroupRevision,
  createGroup,
  getGroupForUser,
  invitePreview,
  joinByToken,
  leaveGroup,
  listMembers,
  listMyGroups,
} from "./groups";
import {
  clearOverride,
  getSquadPlanData,
  listPlanChanges,
  setOverride,
  shareMyPlan,
  unshareMyPlan,
  type SharedSlotInput,
} from "./squadPlan";
import { editNote, listNotes, MAX_NOTE_LENGTH, postNote, removeNote, setPinned } from "./board";
import { getGroupPresence, PRECISE_DEFAULT_MINUTES, setGroupShareMode } from "./presence";
import { answerPing, dismissPing, listInbox, sendPing } from "./pings";
import {
  createMeetingPoint,
  endMeetingPoint,
  getMeetingPoint,
  isSettableStatus,
  listActiveSafetyPoints,
  listMeetingPoints,
  setMyMeetingStatus,
} from "./meetingPoints";
import {
  createGroupEvent,
  deleteGroupEvent,
  getGroupEvent,
  listGroupEvents,
  markEventSeen,
} from "./groupEvents";
import type { PingKind } from "../domain/presence";

export const groups = new Hono<{ Bindings: Env }>();

type Ctx = Context<{ Bindings: Env }>;

/** Ensure + return the calling user, or null when the bearer token is absent/invalid. */
export async function caller(c: Ctx): Promise<UserDto | null> {
  const identity = getUserFromRequest(c.req.raw);
  if (!identity) return null;
  return ensureUser(c.env.DB, identity, new Date().toISOString());
}

/** Best-effort realtime nudge: tell the group's Durable Object to fan out a change.
 * Also bumps the group's revision counter (ETag invalidation) — this is the
 * single chokepoint through which all group mutations pass. */
export async function notifyGroup(env: Env, groupId: string, topic: string): Promise<void> {
  // Bump revision FIRST — ensures any concurrent GET sees the new revision
  // even if the DO fan-out is delayed or fails. 1 D1 write per mutation.
  try { await bumpGroupRevision(env.DB, groupId); } catch { /* best-effort */ }
  try {
    const stub = env.GROUP_ROOM.get(env.GROUP_ROOM.idFromName(groupId));
    await stub.fetch("https://group-room/notify", {
      method: "POST",
      body: JSON.stringify({ topic }),
    });
  } catch {
    // Realtime is an enhancement; clients also refetch on focus. Never fail a write on this.
  }
}

/** Close all WebSocket connections for a specific user in a group's DO.
 * Called BEFORE notifyGroup on leave/kick to prevent the revoked user from
 * receiving further notifications. Best-effort: socket will eventually timeout. */
async function closeUserSocket(env: Env, groupId: string, userId: string): Promise<void> {
  try {
    const stub = env.GROUP_ROOM.get(env.GROUP_ROOM.idFromName(groupId));
    await stub.fetch(`https://group-room/close/${userId}`, { method: "POST" });
  } catch {
    // Best-effort — socket will close on timeout or page navigation.
  }
}

function readString(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : null;
}

function readStringArray(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    if (typeof item === "string" && item.trim() !== "" && out.length < max) out.push(item.trim().slice(0, 64));
  }
  return out;
}

/** Build a scoped weak ETag that is unique per group + endpoint + sub-resource.
 *
 * Format: `W/"g-<fullGroupId>.<scope>-r<revision>"`
 * Examples:
 *   detail  → W/"g-01MAR9746SPWV08D9J8SMT1RBJ.d-r3"
 *   plan    → W/"g-01MAR9746SPWV08D9J8SMT1RBJ.p.FRIDAY-r3"
 *   events  → W/"g-01MAR9746SPWV08D9J8SMT1RBJ.ev-r3"
 *
 * Uses the FULL group ID (26-char ULID) to eliminate collision risk between
 * groups. No secrets are exposed — the group ID is already visible in every
 * API response and URL path the authenticated member sees.
 *
 * This prevents cross-endpoint collisions: a 304 for /events will NEVER match
 * an If-None-Match from /board, even at the same revision. */
function scopedEtag(groupId: string, scope: string, revision: number): string {
  return `W/"g-${groupId}.${scope}-r${revision}"`;
}

/** Check if a revision-based ETag matches the client's If-None-Match.
 *
 * Call AFTER auth + membership (revocation is always evaluated per hit).
 * Cost: auth (1 read) + membership (1 read) + revision (1 read) = 3 D1 rows.
 * On 304: saves all data-fetch queries (5-20 rows depending on endpoint).
 * Returns 304 Response if match, null otherwise (caller proceeds with full query).
 *
 * @param scope  Endpoint namespace (e.g. "d", "ev", "mp", "p.FRIDAY"). Must be
 *               stable per logical resource so the same request always produces
 *               the same ETag. See scopedEtag() for format.
 *
 * Cache-Control: private, no-store prevents browsers from caching across accounts. */
function revisionEtag(c: Ctx, groupId: string, revision: number | null, scope: string): Response | null {
  if (revision == null) return null;
  const etag = scopedEtag(groupId, scope, revision);
  if (etagMatches(c.req.header("if-none-match"), etag)) {
    return new Response(null, {
      status: 304,
      headers: { "Cache-Control": "private, no-store", "ETag": etag },
    });
  }
  return null;
}

/** Respond with JSON + scoped revision-based ETag + private/no-store cache headers.
 *
 * Security contract — enforced by route ordering (caller/member BEFORE this):
 *   1. Auth + membership are ALWAYS evaluated per request (no short-circuit)
 *   2. Revocation is immediate: if membership was lost, the route returns 401/404
 *   3. Cache-Control: private, no-store — browsers never cache group data */
function jsonWithEtag(_c: Ctx, data: unknown, groupId: string, revision: number | null, scope: string, status: 200 | 201 = 200): Response {
  const body = JSON.stringify(data);
  const etag = revision != null
    ? scopedEtag(groupId, scope, revision)
    : undefined;
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
  };
  if (etag) headers["ETag"] = etag;
  return new Response(body, { status, headers });
}

/** Resolve the calling member of a group, or a typed failure for the route to translate. */
async function member(c: Ctx, groupId: string): Promise<{ user: UserDto; group: NonNullable<Awaited<ReturnType<typeof getGroupForUser>>> } | { status: 401 | 404 }> {
  const user = await caller(c);
  if (!user) return { status: 401 };
  const group = await getGroupForUser(c.env.DB, groupId, user.id);
  if (!group) return { status: 404 };
  return { user, group };
}

// --- Specific routes first (Hono matches in order; keep these before "/:id"). ---

// Squads the caller belongs to (drives the Squad tab: empty vs group-home).
groups.get("/mine", async (c) => {
  const user = await caller(c);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const list = await listMyGroups(c.env.DB, user.id);
  // /mine lists multiple groups — no single group revision. Body hash would not save reads.
  return jsonWithEtag(c, { groups: list }, "", null, "mine");
});

// Create a squad (#23.4). Caller becomes owner; an invite token is minted immediately.
groups.post("/", async (c) => {
  const user = await caller(c);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = readString(body.name, 60);
  const festivalId = readString(body.festivalId, 64);
  const emoji = readString(body.emoji, 8);
  if (!name || !festivalId) return c.json({ error: "name and festivalId are required" }, 400);
  try {
    const group = await createGroup(c.env.DB, user.id, { name, emoji, festivalId }, new Date().toISOString());
    return c.json({ group }, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[groups] createGroup error:", msg);
    return c.json({ error: "internal error" }, 500);
  }
});

// Resolve an invite link/QR to its group (the pre-join card #23.6). No membership needed.
// private, no-store: invite token is a capability — never cache.
groups.get("/invite/:token", async (c) => {
  const user = await caller(c);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const preview = await invitePreview(c.env.DB, c.req.param("token"), user.id);
  if (!preview) return c.json({ error: "invite not found" }, 404);
  return new Response(JSON.stringify({ invite: preview }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
});

// Join by invite token (link + QR). Token is the capability, so no group id needed in the path.
groups.post("/join", async (c) => {
  const user = await caller(c);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const token = readString(body.token, 16);
  if (!token) return c.json({ error: "token is required" }, 400);
  const result = await joinByToken(c.env.DB, user.id, token, new Date().toISOString());
  if (!result.ok) {
    return c.json({ error: result.error }, result.error === "not_found" ? 404 : 409);
  }
  await notifyGroup(c.env, result.group.id, "members");
  return c.json({ group: result.group });
});

// --- Parameterized routes. ---

// Group detail + member list (the members / group-home screen #23.7). Members only.
groups.get("/:id", async (c) => {
  const user = await caller(c);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const id = c.req.param("id");
  const group = await getGroupForUser(c.env.DB, id, user.id);
  if (!group) return c.json({ error: "not found" }, 404);
  // group.revision is embedded in getGroupForUser — no separate getGroupRevision call.
  const cached = revisionEtag(c, id, group.revision, "d");
  if (cached) return cached;
  const members = await listMembers(c.env.DB, id, user.id);
  return jsonWithEtag(c, { group, members }, id, group.revision, "d");
});

// --- Shared timetable (Gate 4.3, DEC-013/019). All member-gated; owner-gated where noted. ---

// The squad plan's raw data for one day — the client aggregates it (plurality → favorited → owner).
groups.get("/:id/plan", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const day = readString(c.req.query("day"), 32);
  if (!day) return c.json({ error: "day is required" }, 400);
  const planScope = `p.${day}`;
  // m.group.revision is embedded — no separate getGroupRevision call (D1 rows optimization).
  const cached = revisionEtag(c, m.group.id, m.group.revision, planScope);
  if (cached) return cached;
  const data = await getSquadPlanData(c.env.DB, m.group.id, m.user.id, day);
  return jsonWithEtag(c, { plan: data }, m.group.id, m.group.revision, planScope);
});

// The squad's plan-change history (G4, E07 — DEC-095): who re-shared, the net effect, coalesced.
// Newest first; the client narrates each line. Registered before "/:id/plan/:perfId"-style paths.
groups.get("/:id/plan/history", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  // m.group.revision is embedded — no separate getGroupRevision call (D1 rows optimization).
  const cached = revisionEtag(c, m.group.id, m.group.revision, "ph");
  if (cached) return cached;
  const changes = await listPlanChanges(c.env.DB, m.group.id, m.user.id, 40);
  return jsonWithEtag(c, { changes }, m.group.id, m.group.revision, "ph");
});

// Share my locked plan for a day (#23.8). Body: { day, slots, shareFavorites, favoriteActKeys }.
groups.put("/:id/plan", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const day = readString(body.day, 32);
  if (!day) return c.json({ error: "day is required" }, 400);
  const rawSlots = Array.isArray(body.slots) ? (body.slots as Record<string, unknown>[]) : [];
  const slots: SharedSlotInput[] = [];
  for (const s of rawSlots) {
    const performanceId = readString(s.performanceId, 64);
    if (!performanceId) continue;
    slots.push({
      performanceId,
      startOverrideUtc: readString(s.startOverrideUtc, 40),
      endOverrideUtc: readString(s.endOverrideUtc, 40),
    });
  }
  await shareMyPlan(
    c.env.DB,
    m.group.id,
    m.user.id,
    {
      day,
      slots,
      shareFavorites: body.shareFavorites === true,
      favoriteActKeys: readStringArray(body.favoriteActKeys, 500),
    },
    new Date().toISOString()
  );
  await notifyGroup(c.env, m.group.id, "plan");
  return c.json({ ok: true });
});

// Stop sharing my plan for this squad.
groups.delete("/:id/plan", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  await unshareMyPlan(c.env.DB, m.group.id, m.user.id, new Date().toISOString());
  await notifyGroup(c.env, m.group.id, "plan");
  return c.json({ ok: true });
});

// Owner override (#24.4): pin a performance as the squad pick for its block. Owner only.
groups.post("/:id/plan/override", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  if (m.group.role !== "owner") return c.json({ error: "owner only" }, 403);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const day = readString(body.day, 32);
  const performanceId = readString(body.performanceId, 64);
  if (!day || !performanceId) return c.json({ error: "day and performanceId are required" }, 400);
  await setOverride(c.env.DB, m.group.id, day, performanceId, new Date().toISOString());
  await notifyGroup(c.env, m.group.id, "plan");
  return c.json({ ok: true });
});

// Revert an owner override back to the auto pick. Owner only.
groups.delete("/:id/plan/override", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  if (m.group.role !== "owner") return c.json({ error: "owner only" }, 403);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const day = readString(body.day, 32);
  const performanceId = readString(body.performanceId, 64);
  if (!day || !performanceId) return c.json({ error: "day and performanceId are required" }, 400);
  await clearOverride(c.env.DB, m.group.id, day, performanceId);
  await notifyGroup(c.env, m.group.id, "plan");
  return c.json({ ok: true });
});

// --- Group board (Gate 4.4, UC-39, DEC-013). Lightweight pinned notes; NOT chat. Member-gated. ---

// The board — pinned notes first, newest-first.
groups.get("/:id/board", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  // m.group.revision is embedded — no separate getGroupRevision call (D1 rows optimization).
  const cached = revisionEtag(c, m.group.id, m.group.revision, "b");
  if (cached) return cached;
  const notes = await listNotes(c.env.DB, m.group.id, m.user.id);
  return jsonWithEtag(c, { notes }, m.group.id, m.group.revision, "b");
});

// Post a note. Body: { body }. Trimmed + capped; empty is rejected.
groups.post("/:id/board", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = readString(body.body, MAX_NOTE_LENGTH);
  if (!text) return c.json({ error: "body is required" }, 400);
  const note = await postNote(c.env.DB, m.group.id, m.user.id, text, new Date().toISOString());
  await notifyGroup(c.env, m.group.id, "board");
  return c.json({ note }, 201);
});

// Edit a note's body (author only) or pin/unpin it (owner only). Body: { body? , pinned? }.
groups.put("/:id/board/:noteId", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const noteId = c.req.param("noteId");
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  let changed = false;
  if (typeof body.pinned === "boolean") {
    if (m.group.role !== "owner") return c.json({ error: "owner only" }, 403);
    changed = (await setPinned(c.env.DB, m.group.id, noteId, body.pinned)) || changed;
  }
  if (body.body !== undefined) {
    const text = readString(body.body, MAX_NOTE_LENGTH);
    if (!text) return c.json({ error: "body is required" }, 400);
    changed = (await editNote(c.env.DB, m.group.id, noteId, m.user.id, text, new Date().toISOString())) || changed;
  }
  if (!changed) return c.json({ error: "not found" }, 404);
  await notifyGroup(c.env, m.group.id, "board");
  return c.json({ ok: true });
});

// Remove a note — author removes own; owner removes any.
groups.delete("/:id/board/:noteId", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const ok = await removeNote(c.env.DB, m.group.id, c.req.param("noteId"), m.user.id, m.group.role === "owner");
  if (!ok) return c.json({ error: "not found" }, 404);
  await notifyGroup(c.env, m.group.id, "board");
  return c.json({ ok: true });
});

// --- Live presence (Gate 5.1, UC-22/24 — DEC-007/015/046). Coarse-only; never coordinates. ---

// The squad's "where is everyone" roster for this group (coarse label + freshness + live state),
// plus the caller's pending ping inbox (so one fetch drives both the roster and the answer prompt).
groups.get("/:id/presence", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const now = new Date().toISOString();
  const [presence, inbox] = await Promise.all([
    getGroupPresence(c.env.DB, m.group.id, m.user.id, now),
    listInbox(c.env.DB, m.group.id, m.user.id, now),
  ]);
  // Presence is volatile (GPS updates) — revision ETag would rarely match.
  // Still set private/no-store for security.
  c.header("Cache-Control", "private, no-store");
  return c.json({ presence: { ...presence, inbox } });
});

// Set my sharing mode for this squad (#25.3 + ghost). Body: { mode: stage|precise|ghost, durationMinutes? }.
groups.put("/:id/share", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const mode = body.mode;
  if (mode !== "stage" && mode !== "precise" && mode !== "ghost") {
    return c.json({ error: "mode must be stage|precise|ghost" }, 400);
  }
  const duration = typeof body.durationMinutes === "number" ? body.durationMinutes : PRECISE_DEFAULT_MINUTES;
  await setGroupShareMode(c.env.DB, m.group.id, m.user.id, mode, duration, new Date().toISOString());
  await notifyGroup(c.env, m.group.id, "presence");
  return c.json({ ok: true });
});

// "Where is everyone?" — ping a squad-mate to locate ('locate') or to turn sharing on ('nudge').
groups.post("/:id/ping", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const toUserId = readString(body.toUserId, 64);
  if (!toUserId) return c.json({ error: "toUserId is required" }, 400);
  if (toUserId === m.user.id) return c.json({ error: "cannot ping yourself" }, 400);
  const kind: PingKind = body.kind === "nudge" ? "nudge" : body.kind === "share_plan" ? "share_plan" : "locate";
  const id = await sendPing(c.env.DB, m.group.id, m.user.id, toUserId, kind, new Date().toISOString());
  await notifyGroup(c.env, m.group.id, "ping");
  return c.json({ ok: true, id }, 201);
});

// Answer a ping by declaring a stage (push-reply; works with GPS off). Body: { stageId }.
groups.post("/:id/ping/:pingId/answer", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const stageId = readString(body.stageId, 64);
  if (!stageId) return c.json({ error: "stageId is required" }, 400);
  const ok = await answerPing(c.env.DB, m.group.id, c.req.param("pingId"), m.user.id, stageId, new Date().toISOString());
  if (!ok) return c.json({ error: "not found" }, 404);
  await notifyGroup(c.env, m.group.id, "presence");
  return c.json({ ok: true });
});

// Dismiss a ping without sharing.
groups.post("/:id/ping/:pingId/dismiss", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const ok = await dismissPing(c.env.DB, m.group.id, c.req.param("pingId"), m.user.id, new Date().toISOString());
  if (!ok) return c.json({ error: "not found" }, 404);
  await notifyGroup(c.env, m.group.id, "ping");
  return c.json({ ok: true });
});

// --- Meeting points (Gate 6.1, UC-27 — DEC-014/046/047). "Come to me": an exact opt-in spot the
// squad walks to. Member-gated; the exact coordinate is the creator's explicit share. Photo deferred. ---

// The squad's active meeting points (not archived, not yet expired), newest first.
groups.get("/:id/meeting-points", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  // No ETag: result depends on current time (expired/active filtering).
  // Same revision at different times yields different data.
  const points = await listMeetingPoints(c.env.DB, m.group.festivalId, m.group.id, m.user.id, new Date().toISOString());
  return new Response(JSON.stringify({ meetingPoints: points }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
});

// Drop a meeting point (B4.2). Body: { lat, lng, accuracyMeters?, title?, note?, meetAtUtc?, expiryMinutes? }.
// lat/lng are the creator's exact, intentional share (DEC-046). The creator is marked "going".
groups.post("/:id/meeting-points", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return c.json({ error: "valid lat and lng are required" }, 400);
  }
  const accuracyRaw = Number(body.accuracyMeters);
  const graceRaw = Number(body.graceMinutes);
  const point = await createMeetingPoint(
    c.env.DB,
    m.group.festivalId,
    m.group.id,
    m.user.id,
    {
      lat,
      lng,
      accuracyMeters: Number.isFinite(accuracyRaw) ? Math.round(accuracyRaw) : null,
      title: readString(body.title, 60) ?? "Meeting point",
      note: readString(body.note, 280),
      meetAtUtc: readString(body.meetAtUtc, 40),
      graceMinutes: Number.isFinite(graceRaw) ? graceRaw : null,
      isSafety: body.isSafety === true,
    },
    new Date().toISOString()
  );
  await notifyGroup(c.env, m.group.id, body.isSafety === true ? "safety" : "meeting");
  return c.json({ meetingPoint: point }, 201);
});

// --- Safety / "I'm lost" broadcast (Gate 6.3, #26.5/#26.6 — UC-28, DEC-022). A meeting point flagged
// is_safety: the creator shares their exact spot so the squad converges to help. It lives in its own
// lane (excluded from the regular meeting list), never auto-fades, and ends on "I'm okay" (close). ---

// The squad's active safety broadcasts, each with the converging roster + live ETAs.
groups.get("/:id/safety", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  // No ETag: safety points are time-sensitive (expiry, lifecycle transitions).
  // Same revision at different times yields different data.
  const points = await listActiveSafetyPoints(c.env.DB, m.group.festivalId, m.group.id, m.user.id, new Date().toISOString());
  return new Response(JSON.stringify({ safetyPoints: points }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
});

// One meeting point with the full convergence roster + live ETAs + lifecycle (Gate 6.2, #26.3).
groups.get("/:id/meeting-points/:mpId", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  // No ETag: meeting point has time-sensitive lifecycle (convergence, expiry, ETAs).
  const point = await getMeetingPoint(c.env.DB, m.group.festivalId, m.group.id, c.req.param("mpId"), m.user.id, new Date().toISOString());
  if (!point) return c.json({ error: "not found" }, 404);
  return new Response(JSON.stringify({ meetingPoint: point }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
});

// Set my own status on a point: going / arrived / not_going (the going/here/can't loop, #26.3).
groups.post("/:id/meeting-points/:mpId/status", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const status = typeof body.status === "string" ? body.status : "";
  if (!isSettableStatus(status)) return c.json({ error: "invalid status" }, 400);
  const point = await setMyMeetingStatus(c.env.DB, m.group.festivalId, m.group.id, c.req.param("mpId"), m.user.id, status, new Date().toISOString());
  if (!point) return c.json({ error: "not active" }, 409);
  await notifyGroup(c.env, m.group.id, "meeting");
  return c.json({ meetingPoint: point });
});

// End a point — creator-only. { mode: "close" | "cancel" } (#26.4 close / cancel).
groups.post("/:id/meeting-points/:mpId/end", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const mpId = c.req.param("mpId");
  const now = new Date().toISOString();
  const existing = await getMeetingPoint(c.env.DB, m.group.festivalId, m.group.id, mpId, m.user.id, now);
  if (!existing) return c.json({ error: "not found" }, 404);
  if (!existing.isMine) return c.json({ error: "only the creator can end this" }, 403);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const mode = body.mode === "cancel" ? "cancel" : "close";
  const point = await endMeetingPoint(c.env.DB, m.group.festivalId, m.group.id, mpId, m.user.id, mode, now);
  if (!point) return c.json({ error: "not found" }, 404);
  // Fan out on the lane the point lives in so the right screens refetch and clear the resolved state
  // on every device (E13/DEC-100). Idempotent end → a retry re-broadcasts, so nobody stays stuck.
  await notifyGroup(c.env, m.group.id, existing.isSafety ? "safety" : "meeting");
  return c.json({ meetingPoint: point });
});

// --- Group events (Phase 8, roadmap D2/Q5/Q6). A fixed-time squad commitment ("photo at 16:00") —
// a layer ALONGSIDE the squad plan, never fed into the set aggregation or any personal lock. Any
// member creates one; the creator OR the squad owner deletes it. Fanned out via the "events" topic. ---

// The squad's upcoming + live events (not-yet-ended), earliest first.
groups.get("/:id/events", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  // No ETag: events are time-sensitive (ended/live filtering depends on current time).
  const events = await listGroupEvents(
    c.env.DB,
    m.group.festivalId,
    m.group.id,
    m.user.id,
    m.group.role === "owner",
    new Date().toISOString()
  );
  return new Response(JSON.stringify({ events }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
  });
});

// Create an event (any member, Q6). Body: { title, startsAtUtc, endsAtUtc?, stageId?, note? }.
groups.post("/:id/events", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const title = readString(body.title, 80);
  const startsAtUtc = readString(body.startsAtUtc, 40);
  if (!title || !startsAtUtc || !Number.isFinite(Date.parse(startsAtUtc))) {
    return c.json({ error: "title and a valid startsAtUtc are required" }, 400);
  }
  const endsRaw = readString(body.endsAtUtc, 40);
  const event = await createGroupEvent(
    c.env.DB,
    m.group.festivalId,
    m.group.id,
    m.user.id,
    {
      title,
      note: readString(body.note, 280),
      stageId: readString(body.stageId, 64),
      startsAtUtc,
      endsAtUtc: endsRaw && Number.isFinite(Date.parse(endsRaw)) ? endsRaw : null,
    },
    new Date().toISOString()
  );
  await notifyGroup(c.env, m.group.id, "events");
  return c.json({ event }, 201);
});

// Tick "✓ seen" on an event (any member — the optional V1 acknowledgement).
groups.post("/:id/events/:eventId/seen", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const event = await markEventSeen(
    c.env.DB,
    m.group.festivalId,
    m.group.id,
    c.req.param("eventId"),
    m.user.id,
    m.group.role === "owner",
    new Date().toISOString()
  );
  if (!event) return c.json({ error: "not found" }, 404);
  await notifyGroup(c.env, m.group.id, "events");
  return c.json({ event });
});

// Delete an event — creator OR squad owner (Q6). 404 if it isn't this group's; 403 if not allowed.
groups.delete("/:id/events/:eventId", async (c) => {
  const m = await member(c, c.req.param("id"));
  if ("status" in m) return c.json({ error: "no" }, m.status);
  const eventId = c.req.param("eventId");
  const isOwner = m.group.role === "owner";
  const existing = await getGroupEvent(c.env.DB, m.group.festivalId, m.group.id, eventId, m.user.id, isOwner, new Date().toISOString());
  if (!existing) return c.json({ error: "not found" }, 404);
  if (!existing.canDelete) return c.json({ error: "only the creator or squad owner can delete this" }, 403);
  await deleteGroupEvent(c.env.DB, m.group.id, eventId, m.user.id, isOwner);
  await notifyGroup(c.env, m.group.id, "events");
  return c.json({ ok: true });
});

// Realtime subscription — forwarded to the group's Durable Object. Members only.
// Browsers can't set an Authorization header on a WebSocket handshake, so the token may also
// arrive as `?t=` (upgrade-only); we still ensure the user and verify membership before forwarding.
groups.get("/:id/socket", async (c) => {
  const identity =
    getUserFromRequest(c.req.raw) ??
    parseAuthIdentity(c.req.query("t") ? `Bearer ${c.req.query("t")}` : null);
  if (!identity) return c.json({ error: "unauthorized" }, 401);
  const user = await ensureUser(c.env.DB, identity, new Date().toISOString());
  const id = c.req.param("id");
  const group = await getGroupForUser(c.env.DB, id, user.id);
  if (!group) return c.json({ error: "forbidden" }, 403);
  const stub = c.env.GROUP_ROOM.get(c.env.GROUP_ROOM.idFromName(id));
  // Pass userId to the DO so it can tag the socket for targeted close on leave/kick.
  const doUrl = new URL("https://group-room/socket");
  doUrl.searchParams.set("userId", user.id);
  return stub.fetch(new Request(doUrl.toString(), c.req.raw));
});

// Leave a squad (#23.7 "Leave squad").
// Order: D1 write → close socket → notify remaining members.
// The close MUST happen before notify so the leaving user never receives
// the "members changed" broadcast after their own membership is revoked.
groups.post("/:id/leave", async (c) => {
  const user = await caller(c);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const id = c.req.param("id");
  await leaveGroup(c.env.DB, id, user.id);
  await closeUserSocket(c.env, id, user.id);
  await notifyGroup(c.env, id, "members");
  return c.json({ ok: true });
});
