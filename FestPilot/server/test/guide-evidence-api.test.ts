/**
 * Evidence INSERT-only admin API endpoint tests (HTTP level).
 *
 * Tests the POST /admin/guides/:editionSlug/evidence route:
 * - 201 on valid insert
 * - 409 on duplicate id (conflict / idempotency boundary)
 * - 400 on missing/invalid fields
 * - 400 on non-HTTPS URL
 * - 400 on unknown fields
 * - 404 on non-existent edition
 * - 401 on missing/wrong auth token
 * - 413 on oversized body
 *
 * Required gate tags: [FP-EVIDENCE-API]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { createSqliteDb, makeD1 } from "./d1-shim";
import { admin } from "../src/api/admin";
import {
  listEvidence,
  replaceCategories,
  upsertGuideEdition,
} from "../src/api/guideRepo";
import type { Env } from "../src/env";

const here = path.dirname(fileURLToPath(import.meta.url));
const allMigrations = fs
  .readdirSync(path.join(here, "..", "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => fs.readFileSync(path.join(here, "..", "migrations", f), "utf-8"))
  .join("\n");

const EDITION = "tomorrowland-brasil-2027";
const NOW = "2026-12-26T12:00:00Z";
const TOKEN = "test-admin-token";

function envWith(db: D1Database): Env {
  return { DB: db, ADMIN_TOKEN: TOKEN } as unknown as Env;
}

function authed(body?: unknown): RequestInit {
  const init: RequestInit = {
    method: "POST",
    headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return init;
}

function url(edition = EDITION): string {
  return `/guides/${edition}/evidence`;
}

let d1: D1Database;

beforeEach(async () => {
  const db = await createSqliteDb(allMigrations);
  d1 = makeD1(db);
  await upsertGuideEdition(d1, { slug: EDITION, origin: "test", sourceHash: null }, NOW);
  await replaceCategories(d1, EDITION, [
    { id: "cat-general", nameEn: "General", namePt: "Geral", sortOrder: 0 },
  ]);
});

describe("POST /admin/guides/:editionSlug/evidence", () => {
  it("returns 201 and the evidence record on valid insert", async () => {
    const res = await admin.request(
      url(),
      authed({
        id: "s110",
        url: "https://ims.com.br/en/unidade/ims-paulista/",
        titleEn: "IMS Paulista",
        titlePt: "IMS Paulista",
        publisher: "IMS",
        checkedAtUtc: "2026-12-26T00:00:00.000Z",
        validUntil: null,
      }),
      envWith(d1),
    );
    expect(res.status).toBe(201);
    const body = await res.json() as { evidence: { id: string; url: string } };
    expect(body.evidence.id).toBe("s110");
    expect(body.evidence.url).toBe("https://ims.com.br/en/unidade/ims-paulista/");
  });

  it("persists the evidence in the database", async () => {
    await admin.request(
      url(),
      authed({
        id: "s111",
        url: "https://japanhousesp.com.br/visite/",
        publisher: "Japan House SP",
      }),
      envWith(d1),
    );
    const list = await listEvidence(d1, EDITION);
    const found = list.find((e) => e.id === "s111");
    expect(found).toBeDefined();
    expect(found!.publisher).toBe("Japan House SP");
  });

  it("returns 200 with replay:true on identical id + payload (idempotent)", async () => {
    const payload = { id: "s112", url: "https://example.com/first", publisher: "Test" };
    const first = await admin.request(url(), authed(payload), envWith(d1));
    expect(first.status).toBe(201);

    const replay = await admin.request(url(), authed(payload), envWith(d1));
    expect(replay.status).toBe(200);
    const body = await replay.json() as { evidence: { id: string }; replay: boolean };
    expect(body.replay).toBe(true);
    expect(body.evidence.id).toBe("s112");
  });

  it("returns 409 on duplicate id with different content", async () => {
    await admin.request(
      url(),
      authed({ id: "s150", url: "https://example.com/first" }),
      envWith(d1),
    );
    const res = await admin.request(
      url(),
      authed({ id: "s150", url: "https://example.com/different" }),
      envWith(d1),
    );
    expect(res.status).toBe(409);
    const body = await res.json() as { error: string; id: string };
    expect(body.error).toContain("different content");
    expect(body.id).toBe("s150");
  });

  it("returns 400 for missing id", async () => {
    const res = await admin.request(
      url(),
      authed({ url: "https://example.com/" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for missing url", async () => {
    const res = await admin.request(
      url(),
      authed({ id: "s113" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for non-HTTPS url", async () => {
    const res = await admin.request(
      url(),
      authed({ id: "s114", url: "http://insecure.example.com/" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid id format", async () => {
    const res = await admin.request(
      url(),
      authed({ id: "bad-format", url: "https://example.com/" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for unknown fields", async () => {
    const res = await admin.request(
      url(),
      authed({ id: "s115", url: "https://example.com/", extraField: "nope" }),
      envWith(d1),
    );
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toContain("unknown field");
  });

  it("returns 404 for non-existent edition", async () => {
    const res = await admin.request(
      url("nonexistent-edition"),
      authed({ id: "s116", url: "https://example.com/" }),
      envWith(d1),
    );
    expect(res.status).toBe(404);
  });

  it("returns 401 without auth token", async () => {
    const res = await admin.request(url(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "s117", url: "https://example.com/" }),
    }, envWith(d1));
    expect(res.status).toBe(401);
  });

  it("returns 401 with wrong auth token", async () => {
    const res = await admin.request(url(), {
      method: "POST",
      headers: { "x-admin-token": "wrong-token", "content-type": "application/json" },
      body: JSON.stringify({ id: "s118", url: "https://example.com/" }),
    }, envWith(d1));
    expect(res.status).toBe(401);
  });

  it("returns 413 for oversized body", async () => {
    const res = await admin.request(url(), {
      method: "POST",
      headers: { "x-admin-token": TOKEN, "content-type": "application/json" },
      body: "x".repeat(15_000),
    }, envWith(d1));
    expect(res.status).toBe(413);
  });

  it("inserts with minimal fields (only id + url)", async () => {
    const res = await admin.request(
      url(),
      authed({ id: "s119", url: "https://example.com/minimal" }),
      envWith(d1),
    );
    expect(res.status).toBe(201);
    const body = await res.json() as { evidence: { id: string; titleEn: string | null } };
    expect(body.evidence.titleEn).toBeNull();
  });
});
