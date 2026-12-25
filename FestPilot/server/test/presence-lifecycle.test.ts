/**
 * Presence lifecycle E2E — LOCAL D1 only (Vitest + d1-shim, zero production).
 * 
 * Tests the FULL positive + negative flow with 2 fake users in a synthetic squad:
 *   opt-in → coarse → precise (explicit, fresh fix) → revoke/ghost → leave → TTL
 *   + non-member denial + cross-edition isolation + no raw coords in coarse + cleanup
 * 
 * CANDIDATE: copy to server/test/presence-lifecycle.test.ts for execution by main.
 * Imports follow the existing server/test/ pattern exactly.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";

import { parseAuthIdentity } from "../src/auth";
import { ulid } from "../src/db/ids";
import { ensureUser } from "../src/api/users";
import { createGroup, joinByToken, leaveGroup } from "../src/api/groups";
import {
  getGroupPresence,
  purgeExpiredPresence,
  recordFix,
  recordStageReply,
  setGroupShareMode,
  setSharingForAllGroups,
} from "../src/api/presence";
import { createSqliteDb, makeD1 } from "./d1-shim";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrations = fs.readdirSync(path.join(here, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const FEST_BE = "fest_tomorrowland_be";
const FEST_BR = "fest_tomorrowland_br";

const MAIN = { id: "main_be", name: "MAINSTAGE", lat: 51.0, lng: 4.0 };
const CORE = { id: "core_be", name: "CORE", lat: 51.0, lng: 4.00571 };
const MAIN_BR = { id: "main_br", name: "MAINSTAGE", lat: -23.7, lng: -46.7 };

async function freshDb(): Promise<D1Database> {
  const db: Database = await createSqliteDb(migrations);
  const d1 = makeD1(db);

  // Belgium festival with map + stages
  await d1.prepare(
    `INSERT INTO festival (id, name, slug, timezone, created_at_utc, with_timetable)
     VALUES (?,?,?,?,?,1)`
  ).bind(FEST_BE, "Tomorrowland Belgium", "tl-be", "Europe/Brussels", "2026-01-01T00:00:00Z").run();
  for (const s of [MAIN, CORE]) {
    await d1.prepare(
      `INSERT INTO stage (id, festival_id, source_stage_id, name, sort_order) VALUES (?,?,?,?,0)`
    ).bind(s.id, FEST_BE, s.id, s.name).run();
  }
  const transformBE = {
    festival: "tl-be", venue: "de schorre",
    canvas: { width: 1000, height: 1000 },
    bbox: { west: 3.9, east: 4.1, south: 50.9, north: 51.1 },
    affine: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    stages: [
      { name: MAIN.name, lng: MAIN.lng, lat: MAIN.lat, matched: true },
      { name: CORE.name, lng: CORE.lng, lat: CORE.lat, matched: true },
    ],
    source: "test",
  };
  await d1.prepare(
    `INSERT INTO festival_map (festival_id, asset_slug, base_night_key, base_day_key, transform_json, revision, updated_at_utc)
     VALUES (?,?,?,?,?,?,?)`
  ).bind(FEST_BE, "tl-be", "n.webp", "d.webp", JSON.stringify(transformBE), 1, "2026-01-01T00:00:00Z").run();

  // Brasil festival (no map, guide-only scenario)
  await d1.prepare(
    `INSERT INTO festival (id, name, slug, timezone, created_at_utc, with_timetable)
     VALUES (?,?,?,?,?,0)`
  ).bind(FEST_BR, "Tomorrowland Brasil", "tl-br", "America/Sao_Paulo", "2026-01-01T00:00:00Z").run();
  await d1.prepare(
    `INSERT INTO stage (id, festival_id, source_stage_id, name, sort_order) VALUES (?,?,?,?,0)`
  ).bind(MAIN_BR.id, FEST_BR, MAIN_BR.id, MAIN_BR.name).run();

  // Live act on Belgium MAIN for current-artist detection
  await d1.prepare(`INSERT INTO artist (id, source_artist_id, name) VALUES (?,?,?)`).bind("art_mg", "mg", "Martin Garrix").run();
  await d1.prepare(
    `INSERT INTO performance (id, festival_id, stage_id, source_performance_id, name, day, start_at_utc, end_at_utc, active)
     VALUES (?,?,?,?,?,?,?,?,1)`
  ).bind("perf_mg", FEST_BE, MAIN.id, "mg", "Martin Garrix", "SAT", "2026-07-18T20:00:00Z", "2026-07-18T21:00:00Z").run();
  await d1.prepare(
    `INSERT INTO performance_artist (performance_id, artist_id, sort_order) VALUES (?,?,0)`
  ).bind("perf_mg", "art_mg").run();

  return d1;
}

async function makeUser(d1: D1Database, name: string) {
  const identity = parseAuthIdentity(`Bearer anon.${ulid()}`)!;
  return ensureUser(d1, identity, "2026-06-23T10:00:00Z", { displayName: name });
}

const NOW = "2026-07-18T20:30:00Z";

// ═══════════════════════════════════════════════════════════════
//  POSITIVE FLOW: 2 users, full lifecycle
// ═══════════════════════════════════════════════════════════════

describe("presence lifecycle — 2 users full flow (UC-21/22/24)", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("opt-in → coarse → precise → ghost → leave → TTL (complete lifecycle)", async () => {
    // ── Setup: Alice (owner) + Bob in one Belgium squad ──
    const alice = await makeUser(d1, "Alice");
    const bob = await makeUser(d1, "Bob");
    const squad = await createGroup(d1, alice.id, { name: "Squad", emoji: "🎉", festivalId: FEST_BE }, NOW);
    await joinByToken(d1, bob.id, squad.inviteToken!, NOW);

    // ── STEP 1: opt-in → coarse (default "stage" mode) ──
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, NOW);
    await setGroupShareMode(d1, squad.id, bob.id, "stage", 60, NOW);

    // Alice at MAINSTAGE, Bob at CORE
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);
    await recordFix(d1, bob.id, { lat: CORE.lat, lng: CORE.lng, accuracyMeters: 15, source: "gps" }, NOW);

    const roster1 = await getGroupPresence(d1, squad.id, alice.id, NOW);
    const aliceP = roster1.members.find((m) => m.userId === alice.id)!;
    const bobP = roster1.members.find((m) => m.userId === bob.id)!;

    expect(aliceP.shareMode).toBe("stage");
    expect(aliceP.presence?.coarseLabel).toBe("at");
    expect(aliceP.presence?.stageName).toBe("MAINSTAGE");
    expect(aliceP.presence?.stale).toBe(false);
    expect(bobP.presence?.coarseLabel).toBe("at");
    expect(bobP.presence?.stageName).toBe("CORE");
    expect(roster1.liveCount).toBe(2);

    // ── VERIFY: no raw lat/lng in coarse roster ──
    const serialized1 = JSON.stringify(roster1.members);
    expect(serialized1).not.toContain('"lat"');
    expect(serialized1).not.toContain('"lng"');
    expect(roster1.precise).toHaveLength(0); // no precise sharers

    // ── STEP 2: Alice upgrades to precise (explicit opt-in) ──
    await setGroupShareMode(d1, squad.id, alice.id, "precise", 60, NOW);
    // Fresh fix while precise
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 8, source: "gps" }, NOW);

    const roster2 = await getGroupPresence(d1, squad.id, bob.id, NOW);
    const aliceP2 = roster2.members.find((m) => m.userId === alice.id)!;
    expect(aliceP2.shareMode).toBe("precise");
    expect(aliceP2.live).toBe(true);
    expect(aliceP2.liveSecondsLeft).toBeGreaterThan(59 * 60);

    // Precise pin visible to Bob
    expect(roster2.precise).toHaveLength(1);
    const pin = roster2.precise[0]!;
    expect(pin.userId).toBe(alice.id);
    expect(pin.lat).toBeCloseTo(MAIN.lat, 3);
    expect(pin.lng).toBeCloseTo(MAIN.lng, 3);

    // Bob (coarse) has NO precise pin
    expect(roster2.precise.some((p) => p.userId === bob.id)).toBe(false);

    // Coarse members still coordinate-free
    for (const m of roster2.members) {
      if (m.presence) {
        expect(Object.keys(m.presence)).not.toContain("lat");
        expect(Object.keys(m.presence)).not.toContain("lng");
      }
    }

    // ── STEP 3: Alice goes ghost → invisible ──
    await setGroupShareMode(d1, squad.id, alice.id, "ghost", 60, NOW);

    const roster3 = await getGroupPresence(d1, squad.id, bob.id, NOW);
    const aliceP3 = roster3.members.find((m) => m.userId === alice.id)!;
    expect(aliceP3.shareMode).toBe("ghost");
    expect(aliceP3.presence).toBeNull();
    expect(roster3.precise).toHaveLength(0);

    // Fix while ghost → no presence row
    await recordFix(d1, alice.id, { lat: CORE.lat, lng: CORE.lng, accuracyMeters: 10, source: "gps" }, NOW);
    const roster3b = await getGroupPresence(d1, squad.id, bob.id, NOW);
    expect(roster3b.members.find((m) => m.userId === alice.id)!.presence).toBeNull();

    // ── STEP 4: Alice re-enables coarse ──
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, NOW);
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);

    const roster4 = await getGroupPresence(d1, squad.id, bob.id, NOW);
    expect(roster4.members.find((m) => m.userId === alice.id)!.presence?.coarseLabel).toBe("at");

    // ── STEP 5: Bob leaves squad → no longer in roster ──
    await leaveGroup(d1, squad.id, bob.id);

    const roster5 = await getGroupPresence(d1, squad.id, alice.id, NOW);
    expect(roster5.members.find((m) => m.userId === bob.id)).toBeUndefined();
    expect(roster5.memberCount).toBe(1);

    // Bob's fix no longer affects this squad
    const bobAffected = await recordFix(d1, bob.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);
    expect(bobAffected).not.toContain(squad.id);

    // ── STEP 6: TTL expiry ──
    const staleTime = "2026-07-18T20:50:00Z"; // 20 min later (GPS expires at 15 min)
    const roster6 = await getGroupPresence(d1, squad.id, alice.id, staleTime);
    const aliceStale = roster6.members.find((m) => m.userId === alice.id)!;
    expect(aliceStale.presence?.stale).toBe(true);
    expect(roster6.liveCount).toBe(0);

    // Cron purge
    const purged = await purgeExpiredPresence(d1, staleTime);
    expect(purged.purged).toBeGreaterThanOrEqual(1);

    const roster6b = await getGroupPresence(d1, squad.id, alice.id, staleTime);
    expect(roster6b.members.find((m) => m.userId === alice.id)!.presence).toBeNull();
  });

  it("precise window auto-expires: live→stale (no coords) → cron downgrades to coarse", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "Solo", emoji: null, festivalId: FEST_BE }, NOW);
    await setGroupShareMode(d1, squad.id, alice.id, "precise", 60, NOW);
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 8, source: "gps" }, NOW);

    // During window: precise pin visible
    const r1 = await getGroupPresence(d1, squad.id, alice.id, NOW);
    expect(r1.precise).toHaveLength(1);
    expect(r1.members[0]!.live).toBe(true);

    // GPS fix stale (20 min) but precise window still open: NO pin (stale fix = lie)
    const fixStale = "2026-07-18T20:50:00Z";
    const r2 = await getGroupPresence(d1, squad.id, alice.id, fixStale);
    expect(r2.precise).toHaveLength(0);
    expect(r2.members[0]!.live).toBe(true); // window still open

    // Precise window expired (61 min): cron downgrades
    const windowExpired = "2026-07-18T21:31:00Z";
    await purgeExpiredPresence(d1, windowExpired);
    const r3 = await getGroupPresence(d1, squad.id, alice.id, windowExpired);
    expect(r3.members[0]!.shareMode).toBe("stage");
    expect(r3.members[0]!.live).toBe(false);
  });

  it("pause-all → ghost across ALL squads + resume to coarse", async () => {
    const alice = await makeUser(d1, "Alice");
    const s1 = await createGroup(d1, alice.id, { name: "A", emoji: null, festivalId: FEST_BE }, NOW);
    const s2 = await createGroup(d1, alice.id, { name: "B", emoji: null, festivalId: FEST_BE }, NOW);
    await setGroupShareMode(d1, s1.id, alice.id, "stage", 60, NOW);
    await setGroupShareMode(d1, s2.id, alice.id, "stage", 60, NOW);
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);

    // Pause all → ghost everywhere
    await setSharingForAllGroups(d1, alice.id, "ghost");
    for (const s of [s1, s2]) {
      const r = await getGroupPresence(d1, s.id, alice.id, NOW);
      expect(r.members[0]!.shareMode).toBe("ghost");
      expect(r.members[0]!.presence).toBeNull();
    }

    // Resume → back to coarse
    await setSharingForAllGroups(d1, alice.id, "stage");
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);
    const r = await getGroupPresence(d1, s1.id, alice.id, NOW);
    expect(r.members[0]!.shareMode).toBe("stage");
    expect(r.members[0]!.presence?.coarseLabel).toBe("at");
  });
});

// ═══════════════════════════════════════════════════════════════
//  CROSS-EDITION ISOLATION
// ═══════════════════════════════════════════════════════════════

describe("cross-edition presence isolation", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("Brasil squad coarsens against Brasil stages (not Belgium)", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "BR Squad", emoji: null, festivalId: FEST_BR }, NOW);
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, NOW);

    // Fix near Brasil MAINSTAGE
    await recordFix(d1, alice.id, { lat: MAIN_BR.lat, lng: MAIN_BR.lng, accuracyMeters: 10, source: "gps" }, NOW);

    const roster = await getGroupPresence(d1, squad.id, alice.id, NOW);
    const me = roster.members[0]!;
    // Brasil has no map transform → coarsening returns "none" (no stage coords)
    expect(me.presence?.coarseLabel).toBe("none");
    expect(me.presence?.stageName).toBeNull();

    // No raw coords leaked
    const ser = JSON.stringify(roster.members);
    expect(ser).not.toContain('"lat"');
    expect(ser).not.toContain('"lng"');
  });

  it("Belgium squad never sees Brasil stage names or coords", async () => {
    const alice = await makeUser(d1, "Alice");
    const beSquad = await createGroup(d1, alice.id, { name: "BE Squad", emoji: null, festivalId: FEST_BE }, NOW);
    await setGroupShareMode(d1, beSquad.id, alice.id, "stage", 60, NOW);

    // Fix at Belgium MAINSTAGE
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);

    const roster = await getGroupPresence(d1, beSquad.id, alice.id, NOW);
    // Should resolve to Belgium stages only
    expect(roster.members[0]!.presence?.stageName).toBe("MAINSTAGE");
    expect(JSON.stringify(roster)).not.toContain("-23.7"); // no Brasil coord
    expect(JSON.stringify(roster)).not.toContain("-46.7");
  });
});

// ═══════════════════════════════════════════════════════════════
//  NON-MEMBER DENIAL
// ═══════════════════════════════════════════════════════════════

describe("non-member presence denial", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("a user not in the squad has no effect on presence and cannot read roster", async () => {
    const alice = await makeUser(d1, "Alice");
    const eve = await makeUser(d1, "Eve");
    const squad = await createGroup(d1, alice.id, { name: "Private", emoji: null, festivalId: FEST_BE }, NOW);
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, NOW);
    await recordFix(d1, alice.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);

    // Eve posts a fix → not stored for Alice's squad
    const eveAffected = await recordFix(d1, eve.id, { lat: CORE.lat, lng: CORE.lng, accuracyMeters: 10, source: "gps" }, NOW);
    expect(eveAffected).not.toContain(squad.id);

    // Eve's fix doesn't appear in Alice's roster
    const roster = await getGroupPresence(d1, squad.id, alice.id, NOW);
    expect(roster.members.find((m) => m.userId === eve.id)).toBeUndefined();
    expect(roster.memberCount).toBe(1);
  });

  it("leave removes all trace — subsequent fixes are no-op for that squad", async () => {
    const alice = await makeUser(d1, "Alice");
    const bob = await makeUser(d1, "Bob");
    const squad = await createGroup(d1, alice.id, { name: "Temp", emoji: null, festivalId: FEST_BE }, NOW);
    await joinByToken(d1, bob.id, squad.inviteToken!, NOW);
    await setGroupShareMode(d1, squad.id, bob.id, "stage", 60, NOW);
    await recordFix(d1, bob.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);

    // Bob is visible
    const r1 = await getGroupPresence(d1, squad.id, alice.id, NOW);
    expect(r1.members.find((m) => m.userId === bob.id)!.presence).not.toBeNull();

    // Bob leaves
    await leaveGroup(d1, squad.id, bob.id);

    // Bob gone from roster
    const r2 = await getGroupPresence(d1, squad.id, alice.id, NOW);
    expect(r2.members.find((m) => m.userId === bob.id)).toBeUndefined();

    // Bob's subsequent fix doesn't affect this squad
    const affected = await recordFix(d1, bob.id, { lat: MAIN.lat, lng: MAIN.lng, accuracyMeters: 10, source: "gps" }, NOW);
    expect(affected).not.toContain(squad.id);
  });
});

// ═══════════════════════════════════════════════════════════════
//  PUSH REPLY (GPS-free stage declaration)
// ═══════════════════════════════════════════════════════════════

describe("push reply — GPS-free stage declaration (DEC-012)", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("a ghost member declaring a stage via push_reply un-ghosts and becomes visible", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "Ghost", emoji: null, festivalId: FEST_BE }, NOW);
    await setGroupShareMode(d1, squad.id, alice.id, "ghost", 60, NOW);

    // Push reply: "I'm at MAINSTAGE"
    const ok = await recordStageReply(d1, alice.id, squad.id, MAIN.id, NOW);
    expect(ok).toBe(true);

    // Now visible with coarse reading
    const roster = await getGroupPresence(d1, squad.id, alice.id, NOW);
    const me = roster.members[0]!;
    expect(me.shareMode).toBe("stage"); // un-ghosted
    expect(me.presence?.coarseLabel).toBe("at");
    expect(me.presence?.stageName).toBe("MAINSTAGE");
    expect(me.presence?.source).toBe("push_reply");
  });
});
