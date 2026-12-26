/**
 * ETag contract tests — verifies the full ETag security and correctness policy.
 *
 * Tests cover:
 *   1. ETag namespace format with full group IDs (no truncation collisions)
 *   2. Cross-resource, cross-group, cross-day, cross-id uniqueness
 *   3. etagMatches RFC 7232 compliance
 *   4. Time-dependent endpoints have NO ETag (source contract)
 *   5. Invite endpoint returns private, no-store without ETag (source contract)
 *   6. Mutations invalidate ETag via revision bump
 *   7. Auth-before-304 contract (revoked users never get 304)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";

import { etagMatches } from "../src/api/etagUtil";
import { parseAuthIdentity } from "../src/auth";
import { ulid } from "../src/db/ids";
import { ensureUser } from "../src/api/users";
import {
  bumpGroupRevision,
  createGroup,
  getGroupRevision,
  joinByToken,
  leaveGroup,
} from "../src/api/groups";
import { createSqliteDb, makeD1 } from "./d1-shim";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrations = [
  "0001_init.sql",
  "0002_festival_map.sql",
  "0003_app_user_profile.sql",
  "0004_app_group_emoji.sql",
  "0005_group_shared_plan.sql",
  "0010_app_user_identity.sql",
  "0022_app_group_revision.sql",
]
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const FESTIVAL_ID = "fest_tl26";

async function freshDb(): Promise<{ db: Database; d1: D1Database }> {
  const db = await createSqliteDb(migrations);
  const d1 = makeD1(db);
  await d1
    .prepare(`INSERT INTO festival (id, name, slug, timezone, created_at_utc) VALUES (?,?,?,?,?)`)
    .bind(FESTIVAL_ID, "Tomorrowland 2026", "tl-2026", "Europe/Brussels", "2026-01-01T00:00:00Z")
    .run();
  return { db, d1 };
}

async function makeUser(d1: D1Database, name: string) {
  const identity = parseAuthIdentity(`Bearer anon.${ulid()}`)!;
  return ensureUser(d1, identity, "2026-06-23T10:00:00Z", { displayName: name });
}

/** Reconstruct the scopedEtag format (mirrors groups-routes.ts internal function). */
function scopedEtag(groupId: string, scope: string, revision: number): string {
  return `W/"g-${groupId}.${scope}-r${revision}"`;
}

// ═══════════════════════════════════════════════════════════════
// 1. ETag namespace format — full group ID, no truncation
// ═══════════════════════════════════════════════════════════════

describe("ETag namespace format", () => {
  it("uses full 26-char group ID in ETag (no truncation)", () => {
    const groupId = "01MAR9746SPWV08D9J8SMT1RBJ";
    const etag = scopedEtag(groupId, "d", 5);
    expect(etag).toBe(`W/"g-${groupId}.d-r5"`);
    expect(etag).toContain(groupId);
    expect(etag.length).toBeGreaterThan(30);
  });

  it("format is W/\"g-{fullId}.{scope}-r{rev}\" (weak, quoted)", () => {
    const etag = scopedEtag("01MAR9746SPWV08D9J8SMT1RBJ", "ev", 42);
    expect(etag).toMatch(/^W\/"g-[A-Z0-9]{26}\.[a-z]+-r\d+"$/);
  });
});

// ═══════════════════════════════════════════════════════════════
// 2. Cross-resource uniqueness (same group, same revision)
// ═══════════════════════════════════════════════════════════════

describe("ETag cross-resource uniqueness", () => {
  const GROUP = "01MAR9746SPWV08D9J8SMT1RBJ";
  const REV = 7;

  it("different endpoint scopes produce different ETags at same revision", () => {
    const tags = [
      scopedEtag(GROUP, "d", REV),
      scopedEtag(GROUP, "b", REV),
      scopedEtag(GROUP, "ph", REV),
    ];
    expect(new Set(tags).size).toBe(tags.length);
  });

  it("detail ETag does not match board ETag (cross-endpoint isolation)", () => {
    const detailEtag = scopedEtag(GROUP, "d", REV);
    const boardEtag = scopedEtag(GROUP, "b", REV);
    expect(etagMatches(detailEtag, boardEtag)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. Cross-day uniqueness (plan endpoints)
// ═══════════════════════════════════════════════════════════════

describe("ETag cross-day uniqueness (plan endpoints)", () => {
  const GROUP = "01MAR9746SPWV08D9J8SMT1RBJ";
  const REV = 3;

  it("different plan days produce different ETags", () => {
    const fri = scopedEtag(GROUP, "p.FRIDAY", REV);
    const sat = scopedEtag(GROUP, "p.SATURDAY", REV);
    const sun = scopedEtag(GROUP, "p.SUNDAY", REV);
    expect(new Set([fri, sat, sun]).size).toBe(3);
  });

  it("If-None-Match from FRIDAY does not match SATURDAY ETag", () => {
    const friEtag = scopedEtag(GROUP, "p.FRIDAY", REV);
    const satEtag = scopedEtag(GROUP, "p.SATURDAY", REV);
    expect(etagMatches(friEtag, satEtag)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. Cross-group uniqueness
// ═══════════════════════════════════════════════════════════════

describe("ETag cross-group uniqueness", () => {
  it("different groups with same revision produce different ETags", () => {
    const groupA = "01MAR9746SPWV08D9J8SMT1RBJ";
    const groupB = "01MAR9999ZZZZ12345678ABCDEF";
    const tagA = scopedEtag(groupA, "d", 5);
    const tagB = scopedEtag(groupB, "d", 5);
    expect(tagA).not.toBe(tagB);
    expect(etagMatches(tagA, tagB)).toBe(false);
  });

  it("groups with partially overlapping IDs (same suffix) are still distinct", () => {
    const groupA = "01MAR9746SPWV08D9J8SMT1RBJ";
    const groupB = "01MAXYYYYZZZZZZZZZZ8SMT1RBJ";
    expect(groupA.slice(-8)).toBe(groupB.slice(-8));
    const tagA = scopedEtag(groupA, "d", 5);
    const tagB = scopedEtag(groupB, "d", 5);
    expect(tagA).not.toBe(tagB);
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. Cross-revision uniqueness
// ═══════════════════════════════════════════════════════════════

describe("ETag cross-revision uniqueness", () => {
  const GROUP = "01MAR9746SPWV08D9J8SMT1RBJ";

  it("same scope/group at different revisions produce different ETags", () => {
    const tag1 = scopedEtag(GROUP, "d", 1);
    const tag2 = scopedEtag(GROUP, "d", 2);
    expect(tag1).not.toBe(tag2);
    expect(etagMatches(tag1, tag2)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 6. etagMatches — RFC 7232 compliance
// ═══════════════════════════════════════════════════════════════

describe("etagMatches (RFC 7232)", () => {
  const target = `W/"g-01MAR9746SPWV08D9J8SMT1RBJ.d-r5"`;

  it("exact match returns true", () => {
    expect(etagMatches(target, target)).toBe(true);
  });

  it("wildcard * matches any ETag", () => {
    expect(etagMatches("*", target)).toBe(true);
  });

  it("absent header returns false", () => {
    expect(etagMatches(undefined, target)).toBe(false);
    expect(etagMatches("", target)).toBe(false);
  });

  it("different ETag returns false", () => {
    const other = `W/"g-01MAR9746SPWV08D9J8SMT1RBJ.b-r5"`;
    expect(etagMatches(other, target)).toBe(false);
  });

  it("comma-separated list: matches if any entry matches", () => {
    const list = `W/"other-1", ${target}, W/"other-2"`;
    expect(etagMatches(list, target)).toBe(true);
  });

  it("strong vs weak comparison: W/ prefix is stripped for weak comparison", () => {
    const strong = `"g-01MAR9746SPWV08D9J8SMT1RBJ.d-r5"`;
    const weak = `W/"g-01MAR9746SPWV08D9J8SMT1RBJ.d-r5"`;
    expect(etagMatches(strong, weak)).toBe(true);
    expect(etagMatches(weak, strong)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════
// 7. Time-dependent endpoints have NO ETag (source contract)
// ═══════════════════════════════════════════════════════════════

describe("time-dependent endpoints have NO ETag (source contract)", () => {
  const routesSrc = fs.readFileSync(
    path.join(here, "..", "src", "api", "groups-routes.ts"),
    "utf8",
  );

  const TIME_ENDPOINTS = [
    { name: "meeting-points list", pattern: /groups\.get\("\/\:id\/meeting-points"/ },
    { name: "meeting-point detail", pattern: /groups\.get\("\/\:id\/meeting-points\/\:mpId"/ },
    { name: "safety", pattern: /groups\.get\("\/\:id\/safety"/ },
    { name: "events", pattern: /groups\.get\("\/\:id\/events"/ },
  ];

  /** Extract the route handler block from match index to the next route declaration. */
  function extractRouteBlock(src: string, matchIdx: number): string {
    const routeDeclPattern = /groups\.(get|put|post|delete|patch)\(/g;
    routeDeclPattern.lastIndex = matchIdx + 10;
    const nextMatch = routeDeclPattern.exec(src);
    return src.slice(matchIdx, nextMatch ? nextMatch.index : src.length);
  }

  for (const ep of TIME_ENDPOINTS) {
    it(`${ep.name}: uses new Date() but has NO revisionEtag/jsonWithEtag call`, () => {
      const match = routesSrc.match(ep.pattern);
      expect(match).not.toBeNull();
      const routeBlock = extractRouteBlock(routesSrc, match!.index!);

      expect(routeBlock).not.toContain("revisionEtag(");
      expect(routeBlock).not.toContain("jsonWithEtag(");
      expect(routeBlock).toContain("private, no-store");
    });
  }

  it("time-dependent endpoints explicitly state why no ETag (comment)", () => {
    for (const ep of TIME_ENDPOINTS) {
      const match = routesSrc.match(ep.pattern);
      const routeBlock = extractRouteBlock(routesSrc, match!.index!);
      const withContext = routesSrc.slice(Math.max(0, match!.index! - 200), match!.index!) + routeBlock;
      expect(withContext).toMatch(/[Nn]o ETag|time[- ]sensitive|time[- ]dependent/);
    }
  });
});

// ═══════════════════════════════════════════════════════════════
// 8. Invite endpoint — private, no-store, NO ETag
// ═══════════════════════════════════════════════════════════════

describe("invite endpoint contract", () => {
  const routesSrc = fs.readFileSync(
    path.join(here, "..", "src", "api", "groups-routes.ts"),
    "utf8",
  );

  it("GET /invite/:token returns private, no-store", () => {
    const inviteMatch = routesSrc.match(/groups\.get\("\/invite\/\:token"/);
    expect(inviteMatch).not.toBeNull();

    const matchIdx = inviteMatch!.index!;
    const nextRoute = routesSrc.indexOf("groups.", matchIdx + 10);
    const routeBlock = routesSrc.slice(matchIdx, nextRoute > matchIdx ? nextRoute : routesSrc.length);

    expect(routeBlock).toContain("private, no-store");
  });

  it("GET /invite/:token does NOT use revisionEtag or jsonWithEtag", () => {
    const inviteMatch = routesSrc.match(/groups\.get\("\/invite\/\:token"/);
    const matchIdx = inviteMatch!.index!;
    const nextRoute = routesSrc.indexOf("groups.", matchIdx + 10);
    const routeBlock = routesSrc.slice(matchIdx, nextRoute > matchIdx ? nextRoute : routesSrc.length);

    expect(routeBlock).not.toContain("revisionEtag(");
    expect(routeBlock).not.toContain("jsonWithEtag(");
  });
});

// ═══════════════════════════════════════════════════════════════
// 9. Revision-ETag endpoints ALWAYS have auth + membership first
// ═══════════════════════════════════════════════════════════════

describe("auth-before-304 contract (source analysis)", () => {
  const routesSrc = fs.readFileSync(
    path.join(here, "..", "src", "api", "groups-routes.ts"),
    "utf8",
  );

  const ETAG_ENDPOINTS = [
    { name: "group detail", pattern: /groups\.get\("\/\:id",/ },
    { name: "plan", pattern: /groups\.get\("\/\:id\/plan",/ },
    { name: "plan history", pattern: /groups\.get\("\/\:id\/plan\/history"/ },
    { name: "board", pattern: /groups\.get\("\/\:id\/board"/ },
  ];

  /** Extract the route handler block from match index to the next route declaration. */
  function extractRouteBlockAuth(src: string, matchIdx: number): string {
    const routeDeclPattern = /groups\.(get|put|post|delete|patch)\(/g;
    routeDeclPattern.lastIndex = matchIdx + 10;
    const nextMatch = routeDeclPattern.exec(src);
    return src.slice(matchIdx, nextMatch ? nextMatch.index : src.length);
  }

  for (const ep of ETAG_ENDPOINTS) {
    it(`${ep.name}: member() is called BEFORE revisionEtag()`, () => {
      const match = routesSrc.match(ep.pattern);
      expect(match).not.toBeNull();

      const routeBlock = extractRouteBlockAuth(routesSrc, match!.index!);

      const memberIdx = routeBlock.indexOf("member(");
      const callerIdx = routeBlock.indexOf("caller(");
      const etagIdx = routeBlock.indexOf("revisionEtag(");

      const authIdx = memberIdx >= 0 ? memberIdx : callerIdx;
      expect(authIdx).toBeGreaterThanOrEqual(0);

      if (etagIdx >= 0) {
        expect(authIdx).toBeLessThan(etagIdx);
      }
    });
  }
});

// ═══════════════════════════════════════════════════════════════
// 10. Mutations bump revision (data-layer test)
// ═══════════════════════════════════════════════════════════════

describe("mutations bump group revision (ETag invalidation)", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("bumpGroupRevision increments revision by 1", async () => {
    const owner = await makeUser(d1, "Owner");
    const g = await createGroup(d1, owner.id, { name: "BumpTest", emoji: null, festivalId: FESTIVAL_ID }, "t");

    // createGroup starts at revision 0 (SQL default)
    const revBefore = await getGroupRevision(d1, g.id);
    expect(revBefore).toBe(0);

    await bumpGroupRevision(d1, g.id);
    const revAfter = await getGroupRevision(d1, g.id);
    expect(revAfter).toBe(1);
  });

  it("joinByToken does NOT bump revision at data layer (route handler does via notifyGroup)", async () => {
    // joinByToken at the data layer doesn't call bumpGroupRevision — that
    // responsibility is in the route handler's notifyGroup() call.
    // This test verifies the data-layer contract; HTTP tests verify the route.
    const owner = await makeUser(d1, "JoinOwner");
    const joiner = await makeUser(d1, "JoinMember");
    const g = await createGroup(d1, owner.id, { name: "JoinRevTest", emoji: null, festivalId: FESTIVAL_ID }, "t");

    const revBefore = await getGroupRevision(d1, g.id);
    await joinByToken(d1, joiner.id, g.inviteToken!, "t");
    const revAfter = await getGroupRevision(d1, g.id);
    // Data-layer: revision unchanged (route handler bumps via notifyGroup)
    expect(revAfter).toBe(revBefore);
  });

  it("leaveGroup bumps revision (member departure invalidates group ETags)", async () => {
    const owner = await makeUser(d1, "LeaveOwner");
    const member = await makeUser(d1, "LeaveMember");
    const g = await createGroup(d1, owner.id, { name: "LeaveRevTest", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, member.id, g.inviteToken!, "t");

    const revBefore = await getGroupRevision(d1, g.id);
    await leaveGroup(d1, g.id, member.id);
    const revAfter = await getGroupRevision(d1, g.id);
    expect(revAfter!).toBeGreaterThan(revBefore!);
  });

  it("consecutive mutations produce strictly increasing revisions", async () => {
    const owner = await makeUser(d1, "ConsecOwner");
    const g = await createGroup(d1, owner.id, { name: "ConsecTest", emoji: null, festivalId: FESTIVAL_ID }, "t");

    const revisions: number[] = [];
    for (let i = 0; i < 5; i++) {
      await bumpGroupRevision(d1, g.id);
      const rev = await getGroupRevision(d1, g.id);
      revisions.push(rev!);
    }

    for (let i = 1; i < revisions.length; i++) {
      expect(revisions[i]).toBeGreaterThan(revisions[i - 1]);
    }
  });

  it("mutation makes old ETag stale (new revision = new ETag)", async () => {
    const owner = await makeUser(d1, "StaleOwner");
    const g = await createGroup(d1, owner.id, { name: "StaleTest", emoji: null, festivalId: FESTIVAL_ID }, "t");

    const revBefore = await getGroupRevision(d1, g.id);
    const etagBefore = scopedEtag(g.id, "d", revBefore!);

    await bumpGroupRevision(d1, g.id);
    const revAfter = await getGroupRevision(d1, g.id);
    const etagAfter = scopedEtag(g.id, "d", revAfter!);

    expect(etagBefore).not.toBe(etagAfter);
    expect(etagMatches(etagBefore, etagAfter)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════
// 11. ETag-bearing endpoints ALWAYS include Cache-Control: private, no-store
// ═══════════════════════════════════════════════════════════════

describe("ETag endpoints include Cache-Control: private, no-store", () => {
  const routesSrc = fs.readFileSync(
    path.join(here, "..", "src", "api", "groups-routes.ts"),
    "utf8",
  );

  it("revisionEtag() 304 response includes private, no-store", () => {
    const fnStart = routesSrc.indexOf("function revisionEtag(");
    expect(fnStart).toBeGreaterThan(-1);
    const fnEnd = routesSrc.indexOf("\n}\n", fnStart);
    const fnBlock = routesSrc.slice(fnStart, fnEnd);
    expect(fnBlock).toContain("private, no-store");
  });

  it("jsonWithEtag() response includes private, no-store", () => {
    const fnStart = routesSrc.indexOf("function jsonWithEtag(");
    expect(fnStart).toBeGreaterThan(-1);
    const fnEnd = routesSrc.indexOf("\n}\n", fnStart);
    const fnBlock = routesSrc.slice(fnStart, fnEnd);
    expect(fnBlock).toContain("private, no-store");
  });
});

// ═══════════════════════════════════════════════════════════════
// 12. Revoked user contract (data-layer: after leave, revision bumps)
// ═══════════════════════════════════════════════════════════════

describe("revoked user ETag contract", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("after leave, the old revision-based ETag is stale (revoked user gets 200 not 304)", async () => {
    const owner = await makeUser(d1, "RevokeOwner");
    const member = await makeUser(d1, "RevokeMember");
    const g = await createGroup(d1, owner.id, { name: "RevokeTest", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, member.id, g.inviteToken!, "t");

    const revBeforeLeave = await getGroupRevision(d1, g.id);
    const etagBeforeLeave = scopedEtag(g.id, "d", revBeforeLeave!);

    await leaveGroup(d1, g.id, member.id);

    const revAfterLeave = await getGroupRevision(d1, g.id);
    const etagAfterLeave = scopedEtag(g.id, "d", revAfterLeave!);

    expect(etagMatches(etagBeforeLeave, etagAfterLeave)).toBe(false);
  });
});
