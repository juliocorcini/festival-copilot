/**
 * Evidence INSERT-only endpoint tests.
 *
 * Verifies insertEvidence():
 * - Inserts a new evidence record with valid fields
 * - Returns 409 on duplicate id (idempotency boundary)
 * - Rejects invalid id format (must match s\d{3,5})
 * - Rejects non-HTTPS URLs
 * - Rejects URLs exceeding 2048 chars
 * - Rejects title/publisher exceeding limits
 * - Rejects invalid dates
 * - Returns edition_not_found for unknown edition
 *
 * Required gate tags: [FP-EVIDENCE]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import {
  insertEvidence,
  getGuideEdition,
  listEvidence,
  upsertGuideEdition,
} from "../src/api/guideRepo";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "..", "migrations");
const EDITION = "test-edition";

function loadAllMigrations(): string {
  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((f) => fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf-8")).join("\n");
}

let rawDb: Database;
let db: ReturnType<typeof makeD1>;

beforeEach(async () => {
  const schema = loadAllMigrations();
  rawDb = await createSqliteDb(schema);
  db = makeD1(rawDb);

  rawDb.run(
    `INSERT INTO guide_edition (slug, origin, revision, source_hash, created_at_utc, updated_at_utc)
     VALUES ('${EDITION}', 'test', 1, null, '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
  );
});

describe("insertEvidence", () => {
  it("inserts a valid evidence record", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s110",
      url: "https://ims.com.br/en/unidade/ims-paulista/",
      titleEn: "IMS Paulista",
      titlePt: "IMS Paulista",
      publisher: "IMS",
      checkedAtUtc: "2026-12-26T00:00:00.000Z",
      validUntil: null,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.evidence.id).toBe("s110");
      expect(result.evidence.url).toBe("https://ims.com.br/en/unidade/ims-paulista/");
      expect(result.evidence.publisher).toBe("IMS");
      expect(result.evidence.editionSlug).toBe(EDITION);
    }
  });

  it("returns evidence in listEvidence after insert", async () => {
    await insertEvidence(db as any, EDITION, {
      id: "s111",
      url: "https://japanhousesp.com.br/visite/",
      titleEn: null,
      titlePt: null,
      publisher: "Japan House SP",
      checkedAtUtc: null,
      validUntil: null,
    });

    const list = await listEvidence(db as any, EDITION);
    const found = list.find((e) => e.id === "s111");
    expect(found).toBeDefined();
    expect(found!.url).toBe("https://japanhousesp.com.br/visite/");
  });

  it("returns idempotent replay (ok + replay:true) on identical id + payload", async () => {
    const payload = {
      id: "s112",
      url: "https://museudofutebol.org.br/horarios-e-ingressos/",
      titleEn: "Football Museum",
      titlePt: "Museu do Futebol",
      publisher: "Museu do Futebol",
      checkedAtUtc: "2026-12-26T00:00:00.000Z",
      validUntil: null,
    } as const;

    const first = await insertEvidence(db as any, EDITION, payload);
    expect(first.ok).toBe(true);

    const replay = await insertEvidence(db as any, EDITION, payload);
    expect(replay.ok).toBe(true);
    if (replay.ok) {
      expect(replay.replay).toBe(true);
      expect(replay.evidence.url).toBe(payload.url);
    }
  });

  it("returns 409 conflict when id exists but content differs", async () => {
    await insertEvidence(db as any, EDITION, {
      id: "s113",
      url: "https://museudofutebol.org.br/horarios-e-ingressos/",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });

    const conflict = await insertEvidence(db as any, EDITION, {
      id: "s113",
      url: "https://different-url.com/",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.reason).toBe("conflict");
  });

  it("rejects invalid id format (not sNNN)", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "bad-id",
      url: "https://example.com/",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_input");
  });

  it("rejects non-HTTPS URLs", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s200",
      url: "http://insecure.com/page",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_input");
  });

  it("rejects bare https:// with no hostname", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s207",
      url: "https://",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects URL with username/password", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s208",
      url: "https://user:pass@example.com/page",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects malformed URL", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s209",
      url: "not-a-url-at-all",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects URLs exceeding 2048 characters", async () => {
    const longUrl = "https://example.com/" + "a".repeat(2040);
    const result = await insertEvidence(db as any, EDITION, {
      id: "s201",
      url: longUrl,
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_input");
  });

  it("rejects title exceeding 500 characters", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s202",
      url: "https://example.com/",
      titleEn: "x".repeat(501),
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_input");
  });

  it("rejects invalid checkedAtUtc date", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s203",
      url: "https://example.com/",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: "not-a-date",
      validUntil: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("invalid_input");
  });

  it("returns edition_not_found for unknown edition", async () => {
    const result = await insertEvidence(db as any, "nonexistent-edition", {
      id: "s204",
      url: "https://example.com/",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("edition_not_found");
  });

  it("inserts with null optional fields", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s205",
      url: "https://example.com/minimal",
      titleEn: null,
      titlePt: null,
      publisher: null,
      checkedAtUtc: null,
      validUntil: null,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.evidence.titleEn).toBeNull();
      expect(result.evidence.publisher).toBeNull();
    }
  });

  it("inserts with validUntil date", async () => {
    const result = await insertEvidence(db as any, EDITION, {
      id: "s206",
      url: "https://example.com/dated",
      titleEn: "Dated Source",
      titlePt: "Fonte com Data",
      publisher: "Test Publisher",
      checkedAtUtc: "2026-12-26T00:00:00.000Z",
      validUntil: "2027-05-04T00:00:00.000Z",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.evidence.validUntil).toBe("2027-05-04T00:00:00.000Z");
    }
  });
});


describe("evidence cache revision is atomic and insert-only",()=>{
  const fixture={id:"s555",url:"https://example.com/source",titleEn:null,titlePt:null,publisher:null,checkedAtUtc:null,validUntil:null};
  const revision=async(slug=EDITION)=>(await getGuideEdition(db,slug))!.revision;
  it("bumps only for new insert; replay, conflict, invalid input and missing edition do not bump",async()=>{
    expect(await revision()).toBe(1);
    expect((await insertEvidence(db,EDITION,fixture)).ok).toBe(true);
    expect(await revision()).toBe(2);
    expect(await insertEvidence(db,EDITION,fixture)).toMatchObject({ok:true,replay:true});
    expect(await insertEvidence(db,EDITION,{...fixture,url:"https://other.com/"})).toEqual({ok:false,reason:"conflict"});
    expect(await insertEvidence(db,EDITION,{...fixture,id:"bad"})).toEqual({ok:false,reason:"invalid_input"});
    expect(await insertEvidence(db,"missing",fixture)).toEqual({ok:false,reason:"edition_not_found"});
    expect(await revision()).toBe(2);
    expect(await listEvidence(db,EDITION)).toMatchObject([{id:fixture.id,url:fixture.url}]);
  });
  it("one identical concurrent insert, one replay; conflicting concurrent insert never overwrites",async()=>{
    const same=await Promise.all([insertEvidence(db,EDITION,fixture),insertEvidence(db,EDITION,fixture)]);
    expect(same.filter(x=>x.ok&&!x.replay)).toHaveLength(1);
    expect(same.filter(x=>x.ok&&x.replay)).toHaveLength(1);
    expect(await revision()).toBe(2);
    const other={...fixture,id:"s556"};
    const diff=await Promise.all([insertEvidence(db,EDITION,other),insertEvidence(db,EDITION,{...other,url:"https://other.com/"})]);
    expect(diff.filter(x=>x.ok)).toHaveLength(1);
    expect(diff.filter(x=>!x.ok&&x.reason==="conflict")).toHaveLength(1);
    expect(await revision()).toBe(3);
    expect(await listEvidence(db,EDITION)).toHaveLength(2);
  });
  it("rolls back a new evidence insert when cache revision update fails",async()=>{
    rawDb.run("CREATE TRIGGER simulate_cache_failure BEFORE UPDATE ON guide_edition BEGIN SELECT RAISE(ABORT, 'simulated cache update failure'); END");
    await expect(insertEvidence(db,EDITION,fixture)).rejects.toThrow("simulated cache update failure");
    expect(await listEvidence(db,EDITION)).toHaveLength(0);
    expect(await revision()).toBe(1);
    rawDb.run("DROP TRIGGER simulate_cache_failure");
    expect((await insertEvidence(db,EDITION,fixture)).ok).toBe(true);
    expect(await revision()).toBe(2);
  });
  it("scopes the same ID and cache revision to each edition",async()=>{
    await upsertGuideEdition(db,{slug:"edition-2",origin:"test",sourceHash:null},"2026-12-26T00:00:00.000Z");
    await insertEvidence(db,EDITION,fixture);
    expect(await revision()).toBe(2);
    expect(await revision("edition-2")).toBe(1);
    expect((await insertEvidence(db,"edition-2",{...fixture,url:"https://other.com/"})).ok).toBe(true);
    expect(await revision()).toBe(2);
    expect(await revision("edition-2")).toBe(2);
    expect((await listEvidence(db,EDITION))[0].url).toBe(fixture.url);
  });
});
