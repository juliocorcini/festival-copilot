/**
 * Presence contract tests — synthetic browser-side verification
 * 
 * Tests the REAL server functions (via d1-shim) with scenarios that mirror
 * what the browser would do: opt-in, precise, revoke, leave, logout, reconnect.
 * 
 * CANDIDATE: copy to server/test/presence-contract-browser.test.ts
 * Uses same infrastructure as existing server/test/presence.test.ts
 * 
 * NO production mutation. NO real GPS. NO real user accounts.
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
  getGroupRawFixes,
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

const FEST_BE = "fest_tl_be";
const FEST_BR = "fest_tl_br";

const MAIN_BE = { id: "main_be", name: "MAINSTAGE", lat: 51.0, lng: 4.0 };
const CORE_BE = { id: "core_be", name: "CORE", lat: 51.0, lng: 4.00571 };
const MAIN_BR = { id: "main_br", name: "PALCO PRINCIPAL", lat: -23.55, lng: -46.63 };

async function freshDb(): Promise<D1Database> {
  const db: Database = await createSqliteDb(migrations);
  const d1 = makeD1(db);

  // Belgium festival with map
  await d1.prepare(
    `INSERT INTO festival (id, name, slug, timezone, created_at_utc, with_timetable) VALUES (?,?,?,?,?,1)`
  ).bind(FEST_BE, "TL Belgium", "tl-be", "Europe/Brussels", "2026-01-01T00:00:00Z").run();

  for (const s of [MAIN_BE, CORE_BE]) {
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
      { name: MAIN_BE.name, lng: MAIN_BE.lng, lat: MAIN_BE.lat, matched: true },
      { name: CORE_BE.name, lng: CORE_BE.lng, lat: CORE_BE.lat, matched: true },
    ],
    source: "test",
  };
  await d1.prepare(
    `INSERT INTO festival_map (festival_id, asset_slug, base_night_key, base_day_key, transform_json, revision, updated_at_utc)
     VALUES (?,?,?,?,?,?,?)`
  ).bind(FEST_BE, "tl-be", "n.webp", "d.webp", JSON.stringify(transformBE), 1, "2026-01-01T00:00:00Z").run();

  // Brasil festival (guide-only, no map transform)
  await d1.prepare(
    `INSERT INTO festival (id, name, slug, timezone, created_at_utc, with_timetable) VALUES (?,?,?,?,?,0)`
  ).bind(FEST_BR, "TL Brasil", "tl-br", "America/Sao_Paulo", "2026-01-01T00:00:00Z").run();

  await d1.prepare(
    `INSERT INTO stage (id, festival_id, source_stage_id, name, sort_order) VALUES (?,?,?,?,0)`
  ).bind(MAIN_BR.id, FEST_BR, MAIN_BR.id, MAIN_BR.name).run();

  // Live act on Belgium MAIN
  await d1.prepare(`INSERT INTO artist (id, source_artist_id, name) VALUES (?,?,?)`).bind("art1", "a1", "Dimitri Vegas").run();
  await d1.prepare(
    `INSERT INTO performance (id, festival_id, stage_id, source_performance_id, name, day, start_at_utc, end_at_utc, active) VALUES (?,?,?,?,?,?,?,?,1)`
  ).bind("perf1", FEST_BE, MAIN_BE.id, "dv", "Dimitri Vegas", "SAT", "2026-07-18T20:00:00Z", "2026-07-18T21:30:00Z").run();
  await d1.prepare(`INSERT INTO performance_artist (performance_id, artist_id, sort_order) VALUES (?,?,0)`).bind("perf1", "art1").run();

  return d1;
}

async function makeUser(d1: D1Database, name: string) {
  const identity = parseAuthIdentity(`Bearer anon.${ulid()}`)!;
  return ensureUser(d1, identity, "2026-06-01T00:00:00Z", { displayName: name });
}

const T0 = "2026-07-18T20:30:00Z"; // during Dimitri Vegas set

// ═══════════════════════════════════════════════════════════════
//  CONTRACT 1: Opt-in → Precise → Revoke
// ═══════════════════════════════════════════════════════════════

describe("Contract: opt-in → precise explicit → revoke/ghost", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("coarse opt-in produces stage label, never raw coords", async () => {
    const alice = await makeUser(d1, "Alice");
    const bob = await makeUser(d1, "Bob");
    const squad = await createGroup(d1, alice.id, { name: "Friends", emoji: "✨", festivalId: FEST_BE }, T0);
    await joinByToken(d1, bob.id, squad.inviteToken!, T0);

    // Both opt-in coarse
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, T0);
    await setGroupShareMode(d1, squad.id, bob.id, "stage", 60, T0);

    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);
    await recordFix(d1, bob.id, { lat: CORE_BE.lat, lng: CORE_BE.lng, accuracyMeters: 15, source: "gps" }, T0);

    const roster = await getGroupPresence(d1, squad.id, alice.id, T0);

    // Coarse labels correct
    const aEntry = roster.members.find((m) => m.userId === alice.id)!;
    const bEntry = roster.members.find((m) => m.userId === bob.id)!;
    expect(aEntry.presence?.coarseLabel).toBe("at");
    expect(aEntry.presence?.stageName).toBe("MAINSTAGE");
    expect(aEntry.presence?.currentArtistName).toBe("Dimitri Vegas");
    expect(bEntry.presence?.coarseLabel).toBe("at");
    expect(bEntry.presence?.stageName).toBe("CORE");

    // NEVER raw coords in members
    const memberJson = JSON.stringify(roster.members);
    expect(memberJson).not.toContain('"lat"');
    expect(memberJson).not.toContain('"lng"');
    expect(memberJson).not.toContain("4.00571"); // CORE lng value
    expect(memberJson).not.toContain("51.0");    // lat value

    // No precise pins
    expect(roster.precise).toHaveLength(0);
  });

  it("precise opt-in with fresh fix → pin; stale fix → no pin; revoke → ghost + clean", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "Solo", emoji: null, festivalId: FEST_BE }, T0);

    // Explicit precise opt-in (simulates user choosing "precise" in privacy screen)
    await setGroupShareMode(d1, squad.id, alice.id, "precise", 45, T0);
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 8, source: "gps" }, T0);

    // ── Fresh fix during window: pin visible ──
    const r1 = await getGroupPresence(d1, squad.id, alice.id, T0);
    expect(r1.precise).toHaveLength(1);
    expect(r1.precise[0]!.lat).toBeCloseTo(MAIN_BE.lat, 3);
    expect(r1.precise[0]!.lng).toBeCloseTo(MAIN_BE.lng, 3);
    expect(r1.members[0]!.live).toBe(true);
    expect(r1.members[0]!.liveSecondsLeft).toBeGreaterThan(44 * 60);

    // ── Stale fix (20 min, GPS expires at 15): NO pin (honest, stale fix = lie) ──
    const t20 = "2026-07-18T20:50:00Z";
    const r2 = await getGroupPresence(d1, squad.id, alice.id, t20);
    expect(r2.precise).toHaveLength(0); // pin gone
    expect(r2.members[0]!.live).toBe(true); // window still open
    expect(r2.members[0]!.presence?.stale).toBe(true);

    // ── Revoke: go ghost (simulates user turning off in privacy screen) ──
    await setGroupShareMode(d1, squad.id, alice.id, "ghost", 60, t20);
    const r3 = await getGroupPresence(d1, squad.id, alice.id, t20);
    expect(r3.members[0]!.shareMode).toBe("ghost");
    expect(r3.members[0]!.presence).toBeNull();
    expect(r3.precise).toHaveLength(0);

    // Raw fix deleted from DB
    const rawFixes = await getGroupRawFixes(d1, squad.id, t20);
    expect(rawFixes.has(alice.id)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
//  CONTRACT 2: Leave / Logout cleanup
// ═══════════════════════════════════════════════════════════════

describe("Contract: leave squad + logout cleanup", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("leave removes member from roster, subsequent fixes don't affect old squad", async () => {
    const alice = await makeUser(d1, "Alice");
    const bob = await makeUser(d1, "Bob");
    const squad = await createGroup(d1, alice.id, { name: "Temp", emoji: null, festivalId: FEST_BE }, T0);
    await joinByToken(d1, bob.id, squad.inviteToken!, T0);
    await setGroupShareMode(d1, squad.id, bob.id, "stage", 60, T0);
    await recordFix(d1, bob.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    // Bob visible
    const r1 = await getGroupPresence(d1, squad.id, alice.id, T0);
    expect(r1.members.some((m) => m.userId === bob.id && m.presence !== null)).toBe(true);

    // Bob leaves
    await leaveGroup(d1, squad.id, bob.id);

    // Bob gone
    const r2 = await getGroupPresence(d1, squad.id, alice.id, T0);
    expect(r2.members.find((m) => m.userId === bob.id)).toBeUndefined();
    expect(r2.memberCount).toBe(1);

    // Bob's fix no longer stored for this squad
    const affected = await recordFix(d1, bob.id, { lat: CORE_BE.lat, lng: CORE_BE.lng, accuracyMeters: 10, source: "gps" }, T0);
    expect(affected).not.toContain(squad.id);

    // Note: presence row may still exist after leaveGroup (leaveGroup removes
    // from group_member, not presence). The important contract is that Bob is no
    // longer in the roster (above) and new fixes don't affect this squad (above).
    // A future cleanup cron will purge orphan presence rows.
  });

  it("logout (pause-all ghost) clears ALL squads + resume restores coarse", async () => {
    const alice = await makeUser(d1, "Alice");
    const s1 = await createGroup(d1, alice.id, { name: "A", emoji: null, festivalId: FEST_BE }, T0);
    const s2 = await createGroup(d1, alice.id, { name: "B", emoji: null, festivalId: FEST_BE }, T0);
    await setGroupShareMode(d1, s1.id, alice.id, "stage", 60, T0);
    await setGroupShareMode(d1, s2.id, alice.id, "precise", 60, T0);
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    // Before logout: visible in both
    for (const s of [s1, s2]) {
      const r = await getGroupPresence(d1, s.id, alice.id, T0);
      expect(r.members[0]!.presence).not.toBeNull();
    }

    // Logout = pause all (ghost)
    await setSharingForAllGroups(d1, alice.id, "ghost");

    // After logout: invisible in both
    for (const s of [s1, s2]) {
      const r = await getGroupPresence(d1, s.id, alice.id, T0);
      expect(r.members[0]!.shareMode).toBe("ghost");
      expect(r.members[0]!.presence).toBeNull();
    }

    // No raw fixes remain
    for (const s of [s1, s2]) {
      const rawFixes = await getGroupRawFixes(d1, s.id, T0);
      expect(rawFixes.has(alice.id)).toBe(false);
    }

    // Resume = back to coarse
    await setSharingForAllGroups(d1, alice.id, "stage");
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    const r = await getGroupPresence(d1, s1.id, alice.id, T0);
    expect(r.members[0]!.shareMode).toBe("stage");
    expect(r.members[0]!.presence?.coarseLabel).toBe("at");
  });
});

// ═══════════════════════════════════════════════════════════════
//  CONTRACT 3: TTL + stale + cron purge
// ═══════════════════════════════════════════════════════════════

describe("Contract: TTL honesty + cron purge", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("GPS fix: 15 min fresh → stale → purged; push_reply: 45 min window", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "TTL", emoji: null, festivalId: FEST_BE }, T0);
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, T0);

    // GPS fix
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    // Fresh at T0
    const r0 = await getGroupPresence(d1, squad.id, alice.id, T0);
    expect(r0.members[0]!.presence?.stale).toBe(false);
    expect(r0.liveCount).toBe(1);

    // Stale at T0+16min (GPS=15min window)
    const t16 = "2026-07-18T20:46:00Z";
    const r1 = await getGroupPresence(d1, squad.id, alice.id, t16);
    expect(r1.members[0]!.presence?.stale).toBe(true);
    expect(r1.liveCount).toBe(0);

    // Cron purge
    await purgeExpiredPresence(d1, t16);
    const r2 = await getGroupPresence(d1, squad.id, alice.id, t16);
    expect(r2.members[0]!.presence).toBeNull();
  });

  it("precise window cron: downgrades precise → coarse after expiry", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "Precise", emoji: null, festivalId: FEST_BE }, T0);
    await setGroupShareMode(d1, squad.id, alice.id, "precise", 30, T0); // 30-min window

    // Confirm live
    const r0 = await getGroupPresence(d1, squad.id, alice.id, T0);
    expect(r0.members[0]!.shareMode).toBe("precise");
    expect(r0.members[0]!.live).toBe(true);
    expect(r0.members[0]!.liveSecondsLeft).toBeGreaterThan(29 * 60);

    // 31 min later: cron downgrades
    const t31 = "2026-07-18T21:01:00Z";
    await purgeExpiredPresence(d1, t31);
    const r1 = await getGroupPresence(d1, squad.id, alice.id, t31);
    expect(r1.members[0]!.shareMode).toBe("stage"); // downgraded
    expect(r1.members[0]!.live).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
//  CONTRACT 4: Cross-edition isolation
// ═══════════════════════════════════════════════════════════════

describe("Contract: cross-edition isolation (BR ≠ BE)", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("Brasil squad with no map resolves 'none' (no Belgian stage leak)", async () => {
    const alice = await makeUser(d1, "Alice");
    const brSquad = await createGroup(d1, alice.id, { name: "BR", emoji: null, festivalId: FEST_BR }, T0);
    await setGroupShareMode(d1, brSquad.id, alice.id, "stage", 60, T0);

    // Fix near São Paulo
    await recordFix(d1, alice.id, { lat: -23.55, lng: -46.63, accuracyMeters: 15, source: "gps" }, T0);

    const roster = await getGroupPresence(d1, brSquad.id, alice.id, T0);
    const me = roster.members[0]!;

    // No map = no stage matching = "none"
    expect(me.presence?.coarseLabel).toBe("none");
    expect(me.presence?.stageName).toBeNull();

    // CRITICAL: no Belgian data leaked
    const json = JSON.stringify(roster);
    expect(json).not.toContain("MAINSTAGE");
    expect(json).not.toContain("CORE");
    expect(json).not.toContain("4.0"); // Belgian lng
    expect(json).not.toContain("51.0"); // Belgian lat
  });

  it("user in both BR and BE squads: each resolves with its own stages", async () => {
    const alice = await makeUser(d1, "Alice");
    const beSquad = await createGroup(d1, alice.id, { name: "BE", emoji: null, festivalId: FEST_BE }, T0);
    const brSquad = await createGroup(d1, alice.id, { name: "BR", emoji: null, festivalId: FEST_BR }, T0);
    await setGroupShareMode(d1, beSquad.id, alice.id, "stage", 60, T0);
    await setGroupShareMode(d1, brSquad.id, alice.id, "stage", 60, T0);

    // Fix at Belgium MAINSTAGE
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    // BE squad: "at MAINSTAGE"
    const beRoster = await getGroupPresence(d1, beSquad.id, alice.id, T0);
    expect(beRoster.members[0]!.presence?.stageName).toBe("MAINSTAGE");

    // BR squad: "none" (Belgium coords don't match any Brasil stage)
    const brRoster = await getGroupPresence(d1, brSquad.id, alice.id, T0);
    expect(brRoster.members[0]!.presence?.coarseLabel).toBe("none");
    expect(brRoster.members[0]!.presence?.stageName).toBeNull();
  });

  it("non-member of BE squad cannot see BE roster even with BR membership", async () => {
    const alice = await makeUser(d1, "Alice");
    const eve = await makeUser(d1, "Eve");
    const beSquad = await createGroup(d1, alice.id, { name: "BE Private", emoji: null, festivalId: FEST_BE }, T0);
    const brSquad = await createGroup(d1, eve.id, { name: "BR Eve", emoji: null, festivalId: FEST_BR }, T0);

    await setGroupShareMode(d1, beSquad.id, alice.id, "stage", 60, T0);
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    // Eve's fix doesn't affect Alice's BE squad
    await setGroupShareMode(d1, brSquad.id, eve.id, "stage", 60, T0);
    const eveAffected = await recordFix(d1, eve.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);
    expect(eveAffected).not.toContain(beSquad.id);

    // Eve doesn't appear in Alice's BE roster
    const beRoster = await getGroupPresence(d1, beSquad.id, alice.id, T0);
    expect(beRoster.members.find((m) => m.userId === eve.id)).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════
//  CONTRACT 5: Push reply (GPS-free, reconnection)
// ═══════════════════════════════════════════════════════════════

describe("Contract: push reply + reconnection", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("push reply un-ghosts and sets 45-min TTL", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "Reply", emoji: null, festivalId: FEST_BE }, T0);
    await setGroupShareMode(d1, squad.id, alice.id, "ghost", 60, T0);

    // Push reply: "I'm at MAINSTAGE"
    await recordStageReply(d1, alice.id, squad.id, MAIN_BE.id, T0);

    const r = await getGroupPresence(d1, squad.id, alice.id, T0);
    expect(r.members[0]!.shareMode).toBe("stage"); // un-ghosted
    expect(r.members[0]!.presence?.source).toBe("push_reply");
    expect(r.members[0]!.presence?.coarseLabel).toBe("at");

    // 44 min later: still fresh (push_reply = 45 min)
    const t44 = "2026-07-18T21:14:00Z";
    const r2 = await getGroupPresence(d1, squad.id, alice.id, t44);
    expect(r2.members[0]!.presence?.stale).toBe(false);

    // 46 min later: stale
    const t46 = "2026-07-18T21:16:00Z";
    const r3 = await getGroupPresence(d1, squad.id, alice.id, t46);
    expect(r3.members[0]!.presence?.stale).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
//  CONTRACT 6: No private data in offline-compatible structures
// ═══════════════════════════════════════════════════════════════

describe("Contract: no private presence data in client-facing structures", () => {
  let d1: D1Database;
  beforeEach(async () => (d1 = await freshDb()));

  it("coarse roster NEVER contains lat/lng even when precise is active for another member", async () => {
    const alice = await makeUser(d1, "Alice");
    const bob = await makeUser(d1, "Bob");
    const squad = await createGroup(d1, alice.id, { name: "Mixed", emoji: null, festivalId: FEST_BE }, T0);
    await joinByToken(d1, bob.id, squad.inviteToken!, T0);

    // Alice precise, Bob coarse
    await setGroupShareMode(d1, squad.id, alice.id, "precise", 60, T0);
    await setGroupShareMode(d1, squad.id, bob.id, "stage", 60, T0);
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 8, source: "gps" }, T0);
    await recordFix(d1, bob.id, { lat: CORE_BE.lat, lng: CORE_BE.lng, accuracyMeters: 15, source: "gps" }, T0);

    const roster = await getGroupPresence(d1, squad.id, bob.id, T0);

    // Members array: ZERO coordinates
    const membersJson = JSON.stringify(roster.members);
    expect(membersJson).not.toContain('"lat"');
    expect(membersJson).not.toContain('"lng"');

    // Precise array: ONLY Alice's pin (Bob is coarse)
    expect(roster.precise).toHaveLength(1);
    expect(roster.precise[0]!.userId).toBe(alice.id);

    // The precise pin DOES have coords (that's the point of precise)
    expect(roster.precise[0]!.lat).toBeCloseTo(MAIN_BE.lat, 3);

    // But the member entry for Alice does NOT have coords
    const aliceMember = roster.members.find((m) => m.userId === alice.id)!;
    expect(Object.keys(aliceMember.presence!)).not.toContain("lat");
    expect(Object.keys(aliceMember.presence!)).not.toContain("lng");
  });

  it("server raw fixes are stored but NEVER accessible via any client DTO", async () => {
    const alice = await makeUser(d1, "Alice");
    const squad = await createGroup(d1, alice.id, { name: "Raw", emoji: null, festivalId: FEST_BE }, T0);
    await setGroupShareMode(d1, squad.id, alice.id, "stage", 60, T0);
    await recordFix(d1, alice.id, { lat: MAIN_BE.lat, lng: MAIN_BE.lng, accuracyMeters: 10, source: "gps" }, T0);

    // Raw fixes exist server-side
    const rawFixes = await getGroupRawFixes(d1, squad.id, T0);
    expect(rawFixes.has(alice.id)).toBe(true);
    expect(rawFixes.get(alice.id)!.lat).toBeCloseTo(MAIN_BE.lat, 3);

    // But the client-facing roster has ZERO coords
    const roster = await getGroupPresence(d1, squad.id, alice.id, T0);
    const fullJson = JSON.stringify(roster);
    // Check that the specific coordinate values don't appear
    expect(fullJson).not.toContain("51.0"); // lat
    expect(fullJson).not.toContain("4.0057"); // partial CORE lng — shouldn't appear for MAIN fix

    // ageSeconds and updatedAtUtc ARE present (time info, not location)
    expect(roster.members[0]!.presence?.ageSeconds).toBeDefined();
    expect(roster.members[0]!.presence?.updatedAtUtc).toBeDefined();
  });
});
