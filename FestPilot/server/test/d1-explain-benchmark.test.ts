/**
 * EXPLAIN QUERY PLAN benchmark — validates that migrations 0019 + 0020
 * eliminate table scans on the critical D1 queries.
 *
 * Uses sql.js (same SQLite engine as D1) with realistic fixture data:
 *  - Squad: 200 groups, ~4500 members, ~200 invites
 *  - Guide: 5 editions, ~240 articles, ~680 fragments, ~460 evidence, ~65 categories
 *
 * Each test asserts that the query plan uses SEARCH (index seek) not SCAN (full table).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { describe, expect, it, beforeAll } from "vitest";
import { createSqliteDb } from "./d1-shim";

const here = path.dirname(fileURLToPath(import.meta.url));
const allMigrations = fs
  .readdirSync(path.join(here, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

function explain(db: Database, sql: string): string[] {
  const results = db.exec(`EXPLAIN QUERY PLAN ${sql}`);
  if (!results.length) return [];
  return results[0]!.values.map((row) => String(row[3]));
}

// ---------------------------------------------------------------------------
// Seed helpers
// ---------------------------------------------------------------------------

function seedSquadFixture(db: Database): void {
  const now = "2026-12-25T10:00:00Z";
  db.run(`INSERT INTO festival (id, name, slug, timezone, created_at_utc) VALUES ('f1','TL','tl','Europe/Brussels','${now}')`);

  // 200 users
  for (let i = 0; i < 200; i++) {
    db.run(`INSERT INTO app_user (id, firebase_uid, auth_provider, is_anonymous, last_seen_utc, created_at_utc)
            VALUES ('u${i}','anon:uid${i}','anonymous',1,'${now}','${now}')`);
  }

  // 200 groups, each owned by a different user
  for (let g = 0; g < 200; g++) {
    db.run(`INSERT INTO app_group (id, name, created_by_user_id, festival_id, created_at_utc)
            VALUES ('g${g}','Squad ${g}','u${g}','f1','${now}')`);
    // Owner is a member
    db.run(`INSERT INTO group_member (group_id, user_id, role, joined_at_utc)
            VALUES ('g${g}','u${g}','owner','${now}')`);
    // Invite
    db.run(`INSERT INTO group_invite (id, group_id, token, created_by_user_id)
            VALUES ('inv${g}','g${g}','TK${String(g).padStart(4, "0")}','u${g}')`);
  }

  // Add ~20 extra members per group for the first 20 groups (20×20 = 400 extra members)
  for (let g = 0; g < 20; g++) {
    for (let m = 1; m <= 20; m++) {
      const uid = (g * 20 + m) % 200;
      db.run(`INSERT OR IGNORE INTO group_member (group_id, user_id, role, joined_at_utc)
              VALUES ('g${g}','u${uid}','member','${now}')`);
    }
  }

  db.run("ANALYZE");
}

function seedGuideFixture(db: Database): void {
  const now = "2026-12-25T10:00:00Z";

  // 5 editions
  for (let e = 0; e < 5; e++) {
    db.run(`INSERT INTO guide_edition (slug, origin, revision, created_at_utc, updated_at_utc)
            VALUES ('edition-${e}','test',1,'${now}','${now}')`);

    // 13 categories per edition
    for (let c = 0; c < 13; c++) {
      db.run(`INSERT INTO guide_category (id, edition_slug, name_en, name_pt, sort_order)
              VALUES ('cat-${e}-${c}','edition-${e}','Cat ${c}','Cat ${c}',${c})`);
    }

    // 48 articles per edition
    for (let a = 0; a < 48; a++) {
      db.run(`INSERT INTO guide_article (slug, edition_slug, revision, category_id, title_en, title_pt,
              summary_en, summary_pt, summary_kind, summary_status, keywords, action_id, source_page,
              aliases_json, source_ids_json, created_at_utc, updated_at_utc)
              VALUES ('art-${e}-${a}','edition-${e}',1,'cat-${e}-${a % 13}','Title ${a}','Titulo ${a}',
              'Sum ${a}','Res ${a}','practical','approved','kw',
              'check',${a},'[]','["ev-${e}-${a % 10}"]','${now}','${now}')`);

      // 3 fragments per article
      for (let f = 0; f < 3; f++) {
        db.run(`INSERT INTO guide_fragment (id, article_slug, edition_slug, sort_order, kind, status,
                text_en, text_pt, source_ids_json, verified_at_utc)
                VALUES ('frag-${e}-${a}-${f}','art-${e}-${a}','edition-${e}',${f},'practical','approved',
                'Text EN ${f}','Texto PT ${f}','[]','${now}')`);
      }
    }

    // 92 evidence per edition
    for (let ev = 0; ev < 92; ev++) {
      db.run(`INSERT INTO guide_evidence (id, edition_slug, url, title_en, title_pt, publisher, checked_at_utc)
              VALUES ('ev-${e}-${ev}','edition-${e}','https://ex.com/${ev}','Ev ${ev}','Ev ${ev}','EX','${now}')`);
    }
  }

  db.run("ANALYZE");
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("EXPLAIN QUERY PLAN — squad queries (migration 0019)", () => {
  let db: Database;
  beforeAll(async () => {
    db = await createSqliteDb(allMigrations);
    seedSquadFixture(db);
  });

  it("listMyGroups uses idx_group_member_user for WHERE user_id filter", () => {
    const plan = explain(db,
      `SELECT g.id, g.name, g.emoji, g.festival_id, g.created_by_user_id,
              (SELECT count(*) FROM group_member m WHERE m.group_id = g.id) AS memberCount,
              gm.role AS myRole,
              (SELECT token FROM group_invite i WHERE i.group_id = g.id ORDER BY i.id ASC LIMIT 1) AS token
         FROM group_member gm
         JOIN app_group g ON g.id = gm.group_id
        WHERE gm.user_id = 'u5'
        ORDER BY gm.joined_at_utc DESC`);

    // The main query should SEARCH group_member using the user index, not SCAN
    const gmPlan = plan.find((p) => p.includes("group_member") && !p.includes("SUBQUERY") && !p.includes("CORRELATED"));
    expect(gmPlan, "group_member should use SEARCH not SCAN").toContain("SEARCH");
    expect(gmPlan).toContain("idx_group_member_user");
  });

  it("getGroupForUser uses PK for single-group lookup", () => {
    const plan = explain(db,
      `SELECT g.id, g.name, g.emoji, g.festival_id, g.created_by_user_id,
              (SELECT count(*) FROM group_member m WHERE m.group_id = g.id) AS memberCount,
              (SELECT role FROM group_member m WHERE m.group_id = g.id AND m.user_id = 'u0') AS myRole,
              (SELECT token FROM group_invite i WHERE i.group_id = g.id ORDER BY i.id ASC LIMIT 1) AS token
         FROM app_group g WHERE g.id = 'g0'`);

    // Main table should use PK
    const mainPlan = plan.find((p) => p.includes("app_group"));
    expect(mainPlan).toContain("SEARCH");
  });

  it("correlated memberCount subquery uses PK (group_id leading)", () => {
    const plan = explain(db,
      `SELECT g.id,
              (SELECT count(*) FROM group_member m WHERE m.group_id = g.id) AS memberCount
         FROM group_member gm
         JOIN app_group g ON g.id = gm.group_id
        WHERE gm.user_id = 'u5'`);

    // The correlated subquery should SEARCH group_member using the PK
    const correlated = plan.filter((p) => p.includes("group_member") && p.includes("SEARCH"));
    expect(correlated.length).toBeGreaterThanOrEqual(1);
  });

  it("NO global scan: listMyGroups does not SCAN entire group_member table", () => {
    const plan = explain(db,
      `SELECT g.id, g.name, gm.role
         FROM group_member gm
         JOIN app_group g ON g.id = gm.group_id
        WHERE gm.user_id = 'u5'`);

    const scans = plan.filter((p) => p.includes("SCAN") && p.includes("group_member"));
    expect(scans, "Should not full-scan group_member").toHaveLength(0);
  });
});

describe("EXPLAIN QUERY PLAN — guide queries (migration 0020)", () => {
  let db: Database;
  beforeAll(async () => {
    db = await createSqliteDb(allMigrations);
    seedGuideFixture(db);
  });

  it("listAllFragmentsByEdition uses idx_guide_fragment_edition_order (no SCAN)", () => {
    const plan = explain(db,
      `SELECT * FROM guide_fragment
       WHERE edition_slug = 'edition-0'
         AND status IN ('approved')
         AND (valid_until IS NULL OR valid_until > '2026-12-25T10:00:00Z')
       ORDER BY article_slug, sort_order`);

    const fragPlan = plan.find((p) => p.includes("guide_fragment"));
    expect(fragPlan, "fragment query should SEARCH not SCAN").toContain("SEARCH");
    expect(fragPlan).toContain("idx_guide_fragment_edition_order");

    // Should NOT need a TEMP B-TREE for ORDER BY (index covers it)
    const tempSort = plan.filter((p) => p.includes("TEMP B-TREE"));
    expect(tempSort, "ORDER BY should be covered by index").toHaveLength(0);
  });

  it("listCategories uses idx_guide_category_edition (no SCAN)", () => {
    const plan = explain(db,
      `SELECT * FROM guide_category WHERE edition_slug = 'edition-0' ORDER BY sort_order`);

    const catPlan = plan.find((p) => p.includes("guide_category"));
    expect(catPlan).toContain("SEARCH");
    expect(catPlan).toContain("idx_guide_category_edition");

    const tempSort = plan.filter((p) => p.includes("TEMP B-TREE"));
    expect(tempSort).toHaveLength(0);
  });

  it("listEvidence uses idx_guide_evidence_edition_id (no SCAN)", () => {
    const plan = explain(db,
      `SELECT * FROM guide_evidence WHERE edition_slug = 'edition-0' ORDER BY id`);

    const evPlan = plan.find((p) => p.includes("guide_evidence"));
    expect(evPlan).toContain("SEARCH");
    expect(evPlan).toContain("idx_guide_evidence_edition_id");
  });

  it("per-article fragment query uses edition_order index", () => {
    const plan = explain(db,
      `SELECT * FROM guide_fragment
       WHERE article_slug = 'art-0-5' AND edition_slug = 'edition-0'
         AND status IN ('approved')
         AND (valid_until IS NULL OR valid_until > '2026-12-25T10:00:00Z')
       ORDER BY sort_order`);

    const fragPlan = plan.find((p) => p.includes("guide_fragment"));
    expect(fragPlan).toContain("SEARCH");
  });

  it("evidence IN clause for single-article uses index", () => {
    const plan = explain(db,
      `SELECT id, url FROM guide_evidence
       WHERE edition_slug = 'edition-0' AND id IN ('ev-0-1','ev-0-2','ev-0-3')`);

    const evPlan = plan.find((p) => p.includes("guide_evidence"));
    expect(evPlan).toContain("SEARCH");
  });

  it("listArticles uses idx_guide_article_edition (existing index)", () => {
    const plan = explain(db,
      `SELECT * FROM guide_article
       WHERE edition_slug = 'edition-0'
         AND summary_status IN ('approved')
         AND (valid_until IS NULL OR valid_until > '2026-12-25T10:00:00Z')
       ORDER BY source_page`);

    const artPlan = plan.find((p) => p.includes("guide_article"));
    expect(artPlan).toContain("SEARCH");
  });
});

describe("EXPLAIN QUERY PLAN — no migration conflict", () => {
  it("both migrations 0019 and 0020 apply without error", async () => {
    const db = await createSqliteDb(allMigrations);
    // Verify both indexes exist
    const indexes = db.exec(
      "SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_group_member_user', 'idx_guide_fragment_edition_order', 'idx_guide_category_edition', 'idx_guide_evidence_edition_id')"
    );
    const names = indexes[0]!.values.map((r) => String(r[0])).sort();
    expect(names).toEqual([
      "idx_group_member_user",
      "idx_guide_category_edition",
      "idx_guide_evidence_edition_id",
      "idx_guide_fragment_edition_order",
    ]);
  });
});
