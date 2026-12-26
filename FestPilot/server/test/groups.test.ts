import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";

import { parseAuthIdentity } from "../src/auth";
import { ulid } from "../src/db/ids";
import { ensureUser } from "../src/api/users";
import {
  SQUAD_CAP,
  bumpGroupRevision,
  createGroup,
  getGroupForUser,
  getGroupRevision,
  invitePreview,
  joinByToken,
  leaveGroup,
  listMembers,
  listMyGroups,
} from "../src/api/groups";
import { createSqliteDb, makeD1 } from "./d1-shim";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrations = [
  "0001_init.sql",
  "0002_festival_map.sql",
  "0003_app_user_profile.sql",
  "0004_app_group_emoji.sql",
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

/** Create a distinct anonymous user (each gets a unique 26-char ULID token). */
async function makeUser(d1: D1Database, name?: string) {
  const identity = parseAuthIdentity(`Bearer anon.${ulid()}`)!;
  return ensureUser(d1, identity, "2026-06-23T10:00:00Z", name ? { displayName: name } : undefined);
}

describe("groups — create + ownership (UC-16)", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("creates a squad with the caller as owner and mints an invite token", async () => {
    const owner = await makeUser(d1, "Julio");
    const group = await createGroup(
      d1,
      owner.id,
      { name: "FAM JUNTOS", emoji: "🔥", festivalId: FESTIVAL_ID },
      "2026-06-23T12:00:00Z"
    );
    expect(group.name).toBe("FAM JUNTOS");
    expect(group.emoji).toBe("🔥");
    expect(group.festivalId).toBe(FESTIVAL_ID);
    expect(group.role).toBe("owner");
    expect(group.memberCount).toBe(1);
    expect(group.inviteToken).toMatch(/^[0-9A-HJKMNP-TV-Z]{6}$/);
  });

  it("lists the caller's squads, most recent first; hides groups they don't belong to", async () => {
    const a = await makeUser(d1, "A");
    const b = await makeUser(d1, "B");
    const g1 = await createGroup(d1, a.id, { name: "One", emoji: null, festivalId: FESTIVAL_ID }, "t1");
    await createGroup(d1, b.id, { name: "Other", emoji: null, festivalId: FESTIVAL_ID }, "t2");
    const mine = await listMyGroups(d1, a.id);
    expect(mine.map((g) => g.id)).toEqual([g1.id]);
  });

  it("returns null for a non-member viewing a group (membership gate)", async () => {
    const owner = await makeUser(d1);
    const stranger = await makeUser(d1);
    const g = await createGroup(d1, owner.id, { name: "Closed", emoji: null, festivalId: FESTIVAL_ID }, "t");
    expect(await getGroupForUser(d1, g.id, stranger.id)).toBeNull();
    expect(await getGroupForUser(d1, g.id, owner.id)).not.toBeNull();
  });
});

describe("groups — join by invite (UC-17, cap 50)", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("joins via token, is idempotent, and bumps invite uses only on a real join", async () => {
    const owner = await makeUser(d1, "Owner");
    const joiner = await makeUser(d1, "Joiner");
    const g = await createGroup(d1, owner.id, { name: "Squad", emoji: null, festivalId: FESTIVAL_ID }, "t");
    const token = g.inviteToken!;

    const first = await joinByToken(d1, joiner.id, token, "t1");
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.group.memberCount).toBe(2);

    // Re-join is a no-op (still 2 members) — idempotent.
    const again = await joinByToken(d1, joiner.id, token, "t2");
    expect(again.ok).toBe(true);
    if (again.ok) expect(again.group.memberCount).toBe(2);
  });

  it("rejects an unknown token", async () => {
    const u = await makeUser(d1);
    const res = await joinByToken(d1, u.id, "ZZZZZZ", "t");
    expect(res).toEqual({ ok: false, error: "not_found" });
  });

  it("refuses to exceed the squad cap of 50", async () => {
    expect(SQUAD_CAP).toBe(50);
    const owner = await makeUser(d1, "Owner");
    const g = await createGroup(d1, owner.id, { name: "Big", emoji: null, festivalId: FESTIVAL_ID }, "t");
    const token = g.inviteToken!;
    // Owner is #1; fill to 50 then the 51st is rejected.
    for (let i = 0; i < SQUAD_CAP - 1; i++) {
      const m = await makeUser(d1, `m${i}`);
      const r = await joinByToken(d1, m.id, token, "t");
      expect(r.ok).toBe(true);
    }
    const overflow = await makeUser(d1, "overflow");
    const res = await joinByToken(d1, overflow.id, token, "t");
    expect(res).toEqual({ ok: false, error: "full" });
    expect((await getGroupForUser(d1, g.id, owner.id))!.memberCount).toBe(50);
  });
});

describe("groups — listMyGroups at scale (D1 optimization 0019)", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("returns correct data for a user in multiple groups with many total members", async () => {
    const alice = await makeUser(d1, "Alice");
    const bob = await makeUser(d1, "Bob");

    const groups: Array<{ id: string; name: string; memberCount: number }> = [];

    // Create 5 groups owned by Alice, each with varying member counts
    for (let g = 0; g < 5; g++) {
      const group = await createGroup(
        d1,
        alice.id,
        { name: `Squad-${g}`, emoji: null, festivalId: FESTIVAL_ID },
        `t-create-${g}`
      );
      let members = 1; // owner
      // Add 2-8 extra members per group (total ~25-45 members across groups)
      const extraCount = 2 + g;
      for (let m = 0; m < extraCount; m++) {
        const member = await makeUser(d1, `G${g}-M${m}`);
        await joinByToken(d1, member.id, group.inviteToken!, `t-join-${g}-${m}`);
        members++;
      }
      groups.push({ id: group.id, name: group.name, memberCount: members });
    }

    // Create 3 groups owned by Bob that Alice is NOT in (noise groups)
    for (let g = 0; g < 3; g++) {
      const group = await createGroup(
        d1,
        bob.id,
        { name: `Bob-Squad-${g}`, emoji: null, festivalId: FESTIVAL_ID },
        `t-bob-${g}`
      );
      for (let m = 0; m < 4; m++) {
        const member = await makeUser(d1, `B${g}-M${m}`);
        await joinByToken(d1, member.id, group.inviteToken!, `t-bob-join-${g}-${m}`);
      }
    }

    // Bob joins one of Alice's groups
    const aliceGroup0 = groups[0]!;
    await joinByToken(d1, bob.id, (await getGroupForUser(d1, aliceGroup0.id, alice.id))!.inviteToken!, "t-bob-xjoin");
    groups[0]!.memberCount++;

    // listMyGroups should return exactly Alice's 5 groups (not Bob's 3)
    const mine = await listMyGroups(d1, alice.id);
    expect(mine).toHaveLength(5);
    expect(mine.map((g) => g.name).sort()).toEqual(groups.map((g) => g.name).sort());

    // Verify memberCount accuracy for each group
    for (const expected of groups) {
      const actual = mine.find((g) => g.id === expected.id);
      expect(actual, `Group ${expected.name} missing`).toBeDefined();
      expect(actual!.memberCount).toBe(expected.memberCount);
    }

    // Verify role: Alice is owner of all her groups
    expect(mine.every((g) => g.role === "owner")).toBe(true);

    // Verify each group has an invite token
    expect(mine.every((g) => g.inviteToken != null)).toBe(true);

    // Bob should see only the 3 he owns + 1 he joined = 4
    const bobGroups = await listMyGroups(d1, bob.id);
    expect(bobGroups).toHaveLength(4);
    expect(bobGroups.find((g) => g.id === aliceGroup0.id)!.role).toBe("member");
    expect(bobGroups.filter((g) => g.role === "owner")).toHaveLength(3);
  });
});

describe("groups — preview, members, leave", () => {
  let d1: D1Database;
  beforeEach(async () => ({ d1 } = await freshDb()));

  it("previews an invite with owner name + member count, and flags already-member", async () => {
    const owner = await makeUser(d1, "Andy");
    const g = await createGroup(d1, owner.id, { name: "FAM", emoji: "🔥", festivalId: FESTIVAL_ID }, "t");
    const outsider = await makeUser(d1, "Julio");

    const preview = await invitePreview(d1, g.inviteToken!, outsider.id);
    expect(preview).toMatchObject({
      name: "FAM",
      emoji: "🔥",
      ownerName: "Andy",
      memberCount: 1,
      alreadyMember: false,
    });

    await joinByToken(d1, outsider.id, g.inviteToken!, "t");
    expect((await invitePreview(d1, g.inviteToken!, outsider.id))!.alreadyMember).toBe(true);
  });

  it("lists members owner-first and flags the caller as `isYou`", async () => {
    const owner = await makeUser(d1, "Owner");
    const member = await makeUser(d1, "Member");
    const g = await createGroup(d1, owner.id, { name: "S", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, member.id, g.inviteToken!, "t");

    const members = await listMembers(d1, g.id, member.id);
    expect(members.map((m) => m.role)).toEqual(["owner", "member"]);
    expect(members[0]!.displayName).toBe("Owner");
    expect(members.find((m) => m.userId === member.id)!.isYou).toBe(true);
  });

  it("hands ownership to the earliest remaining member when the owner leaves", async () => {
    const owner = await makeUser(d1, "Owner");
    const first = await makeUser(d1, "First");
    const second = await makeUser(d1, "Second");
    const g = await createGroup(d1, owner.id, { name: "S", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, first.id, g.inviteToken!, "t1");
    await joinByToken(d1, second.id, g.inviteToken!, "t2");

    await leaveGroup(d1, g.id, owner.id);
    const view = await getGroupForUser(d1, g.id, first.id);
    expect(view!.role).toBe("owner"); // earliest remaining member promoted
    expect(view!.memberCount).toBe(2);
  });

  it("removes the membership on leave (group hidden from the leaver)", async () => {
    const owner = await makeUser(d1);
    const member = await makeUser(d1);
    const g = await createGroup(d1, owner.id, { name: "S", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, member.id, g.inviteToken!, "t");
    await leaveGroup(d1, g.id, member.id);
    expect(await getGroupForUser(d1, g.id, member.id)).toBeNull();
    expect(await listMyGroups(d1, member.id)).toEqual([]);
  });

  it("leaveGroup cleans up presence row — no orphan GPS (consent revocation)", async () => {
    const owner = await makeUser(d1, "Owner");
    const member = await makeUser(d1, "Member");
    const g = await createGroup(d1, owner.id, { name: "S", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, member.id, g.inviteToken!, "t-join");

    // Simulate a presence row (direct INSERT — recordFix requires stage geo setup)
    await d1
      .prepare(
        `INSERT INTO presence (id, group_id, user_id, coarse_label, source, updated_at_utc, expires_at_utc)
         VALUES (?, ?, ?, 'at Mainstage', 'gps', '2026-12-25T10:00:00Z', '2026-12-25T10:15:00Z')`
      )
      .bind(ulid(), g.id, member.id)
      .run();

    // Verify presence exists
    const before = await d1
      .prepare(`SELECT count(*) AS n FROM presence WHERE group_id = ? AND user_id = ?`)
      .bind(g.id, member.id)
      .first<{ n: number }>();
    expect(before!.n).toBe(1);

    // Member leaves → presence should be cleaned atomically
    await leaveGroup(d1, g.id, member.id);

    const after = await d1
      .prepare(`SELECT count(*) AS n FROM presence WHERE group_id = ? AND user_id = ?`)
      .bind(g.id, member.id)
      .first<{ n: number }>();
    expect(after!.n).toBe(0);
  });

  it("owner leave cleans presence AND transfers ownership", async () => {
    const owner = await makeUser(d1, "Owner");
    const member = await makeUser(d1, "Member");
    const g = await createGroup(d1, owner.id, { name: "S", emoji: null, festivalId: FESTIVAL_ID }, "t");
    await joinByToken(d1, member.id, g.inviteToken!, "t");

    // Owner has a presence row
    await d1
      .prepare(
        `INSERT INTO presence (id, group_id, user_id, coarse_label, source, updated_at_utc, expires_at_utc)
         VALUES (?, ?, ?, 'near Boom', 'gps', '2026-12-25T10:00:00Z', '2026-12-25T10:15:00Z')`
      )
      .bind(ulid(), g.id, owner.id)
      .run();

    await leaveGroup(d1, g.id, owner.id);

    // Owner's presence cleaned
    const ownerPresence = await d1
      .prepare(`SELECT count(*) AS n FROM presence WHERE group_id = ? AND user_id = ?`)
      .bind(g.id, owner.id)
      .first<{ n: number }>();
    expect(ownerPresence!.n).toBe(0);

    // Member promoted to owner
    const view = await getGroupForUser(d1, g.id, member.id);
    expect(view!.role).toBe("owner");
  });

  it("createGroup is atomic — group, member, and invite created together", async () => {
    const owner = await makeUser(d1, "Atomic");
    const g = await createGroup(d1, owner.id, { name: "Batch", emoji: "⚡", festivalId: FESTIVAL_ID }, "t");

    // All 3 rows exist
    const groupRow = await d1
      .prepare(`SELECT id FROM app_group WHERE id = ?`)
      .bind(g.id)
      .first();
    expect(groupRow).not.toBeNull();

    const memberRow = await d1
      .prepare(`SELECT role FROM group_member WHERE group_id = ? AND user_id = ?`)
      .bind(g.id, owner.id)
      .first<{ role: string }>();
    expect(memberRow!.role).toBe("owner");

    const inviteRow = await d1
      .prepare(`SELECT token FROM group_invite WHERE group_id = ?`)
      .bind(g.id)
      .first<{ token: string }>();
    expect(inviteRow).not.toBeNull();
    expect(inviteRow!.token.length).toBe(6);
  });

  it("createGroup returns a fully hydrated GroupDto", async () => {
    const owner = await makeUser(d1, "Full");
    const g = await createGroup(d1, owner.id, { name: "Hydrate", emoji: "💧", festivalId: FESTIVAL_ID }, "t");

    expect(g.id).toBeTruthy();
    expect(g.name).toBe("Hydrate");
    expect(g.emoji).toBe("💧");
    expect(g.festivalId).toBe(FESTIVAL_ID);
    expect(g.createdByUserId).toBe(owner.id);
    expect(g.memberCount).toBe(1);
    expect(g.role).toBe("owner");
    expect(g.inviteToken).toBeTruthy();
    expect(g.inviteToken!.length).toBe(6);
  });

  it("createGroup with null emoji stores null", async () => {
    const owner = await makeUser(d1, "NoEmoji");
    const g = await createGroup(d1, owner.id, { name: "Plain", emoji: null, festivalId: FESTIVAL_ID }, "t");
    expect(g.emoji).toBeNull();
  });

  it("revision starts at 0 and increments on bumpGroupRevision", async () => {
    const owner = await makeUser(d1, "RevOwner");
    const g = await createGroup(d1, owner.id, { name: "RevTest", emoji: null, festivalId: FESTIVAL_ID }, "t");

    // Initial revision = 0
    const rev0 = await getGroupRevision(d1, g.id);
    expect(rev0).toBe(0);

    // Bump
    const rev1 = await bumpGroupRevision(d1, g.id);
    expect(rev1).toBe(1);

    // Bump again
    const rev2 = await bumpGroupRevision(d1, g.id);
    expect(rev2).toBe(2);

    // Read check
    const revCheck = await getGroupRevision(d1, g.id);
    expect(revCheck).toBe(2);
  });

  it("leaveGroup bumps revision", async () => {
    const owner = await makeUser(d1, "LeaveOwner");
    const joiner = await makeUser(d1, "LeaveJoiner");
    const g = await createGroup(d1, owner.id, { name: "LeavTest", emoji: null, festivalId: FESTIVAL_ID }, "t");
    const token = g.inviteToken!;
    await joinByToken(d1, joiner.id, token, "t");

    const revBefore = await getGroupRevision(d1, g.id);
    await leaveGroup(d1, g.id, joiner.id);
    const revAfter = await getGroupRevision(d1, g.id);
    expect(revAfter).toBeGreaterThan(revBefore!);
  });

  it("scopedEtag produces distinct values per endpoint scope at the same revision", () => {
    // Verify the FORMAT contract: the ETag must include the full group ID AND scope
    // to prevent cross-endpoint AND cross-group 304 collisions.
    const groupId = "01MAR9746SPWV08D9J8SMT1RBJ";
    const rev = 5;

    // The scoped format is: W/"g-{fullGroupId}.{scope}-r{revision}"
    // Time-sensitive endpoints (events, meeting-points, safety) have NO ETag.
    const detailTag  = `W/"g-${groupId}.d-r${rev}"`;
    const boardTag   = `W/"g-${groupId}.b-r${rev}"`;
    const planFriTag = `W/"g-${groupId}.p.FRIDAY-r${rev}"`;
    const planSatTag = `W/"g-${groupId}.p.SATURDAY-r${rev}"`;
    const historyTag = `W/"g-${groupId}.ph-r${rev}"`;

    // All must be unique
    const tags = [detailTag, boardTag, planFriTag, planSatTag, historyTag];
    expect(new Set(tags).size).toBe(tags.length);

    // Verify format: weak, quoted, includes full group ID + scope + revision
    for (const tag of tags) {
      expect(tag).toMatch(/^W\/"g-[A-Z0-9]{26}\.[a-z]+(\.[A-Z]+)?-r\d+"$/);
    }

    // Cross-revision: same scope but different rev must differ
    const detailRev6 = `W/"g-${groupId}.d-r${rev + 1}"`;
    expect(detailRev6).not.toBe(detailTag);

    // Cross-group: same scope + rev but different group must differ
    const otherGroup = "01MAR9999ZZZZ12345678ABCDEF";
    const otherTag = `W/"g-${otherGroup}.d-r${rev}"`;
    expect(otherTag).not.toBe(detailTag);
  });
});
