// Admin back-office API (R11 / DEC-057). A single guarded route group: every request must carry the
// `x-admin-token` secret (a proper admin login is a later add). Mounted at /admin by the Worker entry.
// Routes stay thin — they delegate to adminRepo / festivalSuggestions / repo / ingest (guidelines §2.1).

import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "../env";
import { getAdminOverview, getLineupDashboard } from "./adminRepo";
import {
  isSuggestionStatus,
  listFestivalSuggestions,
  updateSuggestionStatus,
} from "./festivalSuggestions";
import { getFestivalMap, upsertFestivalMap, casUpdateFestivalMap, casInsertFestivalMap, type FestivalMapInput } from "./repo";
import {
  buildPublicCatalog,
  bumpEditionRevision,
  categoryExistsForEdition,
  ensureDefaultCategory,
  ensureGuideEdition,
  getArticle,
  getGuideEdition,
  insertArticleOnly,
  listGuideEditions,
  patchFragment,
  appendFragment,
  rollbackAppendedFragment,
  insertEvidence,
  setArticleStatus,
  updateArticleRevision,
  type ArticleRevisionPatch,
  type FactKind,
  type GuideArticle,
} from "./guideRepo";
import { isValidTemplateType } from "../../../shared/guideTemplateConstants";
import { validateTemplatePayload } from "../../../shared/guideTemplateValidation";
import { validatePayloadSize } from "./guidePayloadSecurity";
import { etagMatches } from "./etagUtil";
import { readBoundedBody } from "./boundedBody";
import { MAX_MAP_BASE_BYTES, MEDIA_CONTENT_TYPES, putImage } from "../media/store";
import { getDataSource, readDataSourceInput, upsertDataSource } from "./dataSource";
import { listPois, readPoiInputs, replacePois } from "./poiRepo";
import { listTravelTimes, readTravelTimeInputs, replaceTravelTimes } from "./travelTimeRepo";
import { getMetrics, listAllUsers } from "./metricsRepo";
import {
  getInjectableStages,
  injectStageFix,
  listTestableGroups,
  listTestMembers,
  purgeTestData,
  spawnTestMember,
} from "./testConsole";
import { notifyGroup } from "./groups-routes";
import {
  festivalSlugExists,
  getIngestTarget,
  ingestAllFestivals,
  ingestFestival,
  onboardFestival,
  readMetaPatch,
  readOnboardInput,
  updateFestivalMeta,
} from "../ingest/festivals";
import { PROTOTYPES } from "../prototypes";
import type { MapTransformDoc } from "./dto";

export interface TransformValidationError {
  field: string;
  message: string;
}

export function validateMapTransform(t: MapTransformDoc): TransformValidationError[] {
  const errors: TransformValidationError[] = [];
  if (!t.canvas || !Number.isFinite(t.canvas.width) || t.canvas.width <= 0) {
    errors.push({ field: "canvas.width", message: `Canvas width must be positive (got ${t.canvas?.width})` });
  }
  if (!t.canvas || !Number.isFinite(t.canvas.height) || t.canvas.height <= 0) {
    errors.push({ field: "canvas.height", message: `Canvas height must be positive (got ${t.canvas?.height})` });
  }
  if (t.affine) {
    for (const k of ["a", "b", "c", "d", "e", "f"] as const) {
      if (!Number.isFinite(t.affine[k])) {
        errors.push({ field: `affine.${k}`, message: `Coefficient '${k}' must be finite (got ${t.affine[k]})` });
      }
    }
    const det = t.affine.a * t.affine.e - t.affine.b * t.affine.d;
    if (Number.isFinite(det) && det === 0) {
      errors.push({ field: "affine", message: "Singular affine (determinant = 0)" });
    }
  } else {
    errors.push({ field: "affine", message: "Affine transform is required" });
  }
  if (t.bbox) {
    const { south, north } = t.bbox;
    const hasNonZero = t.bbox.west !== 0 || t.bbox.east !== 0 || south !== 0 || north !== 0;
    if (hasNonZero && south > north) {
      errors.push({ field: "bbox", message: `Inverted: south (${south}) > north (${north})` });
    }
  }
  if (Array.isArray(t.stages)) {
    for (const s of t.stages) {
      if (!Number.isFinite(s.lng) || !Number.isFinite(s.lat)) {
        errors.push({ field: `stages[${s.name}]`, message: `Non-finite coordinates` });
      }
    }
  }
  // Validate presenceRadii — independent of client UI, server-authoritative limits.
  // Defaults: at=70, near=220, between=450, far=700 — must stay monotonic (at < near < between < far).
  if (t.presenceRadii) {
    const rLimits: Record<string, { min: number; max: number }> = {
      atRadiusM: { min: 10, max: 500 },
      nearRadiusM: { min: 50, max: 1000 },
      betweenMaxM: { min: 100, max: 2000 },
      farNearM: { min: 200, max: 3000 },
    };
    for (const [key, lim] of Object.entries(rLimits)) {
      const val = (t.presenceRadii as Record<string, unknown>)[key];
      if (val !== undefined && val !== null) {
        if (typeof val !== "number" || !Number.isFinite(val)) {
          errors.push({ field: `presenceRadii.${key}`, message: `Must be a finite number (got ${val})` });
        } else if (val < lim.min || val > lim.max) {
          errors.push({ field: `presenceRadii.${key}`, message: `Must be ${lim.min}–${lim.max} (got ${val})` });
        }
      }
    }
    // Monotonic constraint: at < near < between < far (using defaults for omitted fields)
    const resolved = {
      at: (typeof t.presenceRadii.atRadiusM === "number" && Number.isFinite(t.presenceRadii.atRadiusM)) ? t.presenceRadii.atRadiusM : 70,
      near: (typeof t.presenceRadii.nearRadiusM === "number" && Number.isFinite(t.presenceRadii.nearRadiusM)) ? t.presenceRadii.nearRadiusM : 220,
      between: (typeof t.presenceRadii.betweenMaxM === "number" && Number.isFinite(t.presenceRadii.betweenMaxM)) ? t.presenceRadii.betweenMaxM : 450,
      far: (typeof t.presenceRadii.farNearM === "number" && Number.isFinite(t.presenceRadii.farNearM)) ? t.presenceRadii.farNearM : 700,
    };
    if (resolved.at >= resolved.near) {
      errors.push({ field: "presenceRadii", message: `at (${resolved.at}) must be < near (${resolved.near})` });
    }
    if (resolved.near >= resolved.between) {
      errors.push({ field: "presenceRadii", message: `near (${resolved.near}) must be < between (${resolved.between})` });
    }
    if (resolved.between >= resolved.far) {
      errors.push({ field: "presenceRadii", message: `between (${resolved.between}) must be < far (${resolved.far})` });
    }
  }
  return errors;
}

export const admin = new Hono<{ Bindings: Env }>();

// The admin UI is served from the app origin (a guarded route group); allow the token header cross-origin.
admin.use("*", cors({ origin: "*", allowHeaders: ["x-admin-token", "content-type", "accept"] }));

// Single gate for the whole group: a missing/!match token is rejected before any handler runs.
admin.use("*", async (c, next) => {
  const token = c.req.header("x-admin-token");
  if (!c.env.ADMIN_TOKEN || token !== c.env.ADMIN_TOKEN) {
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});

// Token probe — the web AdminGate calls this to validate a pasted token (200 = valid, 401 = not).
admin.get("/ping", (c) => c.json({ ok: true }));

// R11.1a — Festivals overview: global KPIs + per-festival health (lineup / timetable / map).
admin.get("/overview", async (c) => {
  const overview = await getAdminOverview(c.env.DB);
  return c.json(overview);
});

// R11.1c — Add a festival (DEC-063): register its official lineup page + run the parametric
// ingest. No new scraper, no hardcoded lineup — a new festival is imported exactly like the seed.
admin.post("/festivals", async (c) => {
  const parsed = readOnboardInput(await c.req.json().catch(() => null));
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);

  if (await festivalSlugExists(c.env.DB, parsed.value.slug)) {
    return c.json({ error: `a festival with slug "${parsed.value.slug}" already exists` }, 409);
  }

  const result = await onboardFestival(c.env, parsed.value);
  if (result.status === "error") {
    // Honest failure (DEC-063): we couldn't resolve a lineup from that page — nothing is fabricated.
    return c.json({ error: `could not import a lineup from that page: ${result.error ?? "unknown error"}` }, 502);
  }
  return c.json({ ...result, slug: parsed.value.slug, name: parsed.value.name }, 201);
});

// R11.1c — Edit festival metadata (rename / fix timezone). Slug stays stable (it's the client key).
admin.patch("/festivals/:id", async (c) => {
  const parsed = readMetaPatch(await c.req.json().catch(() => null));
  if (!parsed.ok) return c.json({ error: parsed.error }, 400);
  const ok = await updateFestivalMeta(c.env.DB, c.req.param("id"), parsed.value);
  if (!ok) return c.json({ error: "festival not found" }, 404);
  return c.json({ ok: true, ...parsed.value });
});

// R11.1c — Re-import ONE festival now (the per-festival "Re-import" action on the dashboard).
admin.post("/festivals/:id/ingest", async (c) => {
  const target = await getIngestTarget(c.env.DB, c.req.param("id"));
  if (!target) return c.json({ error: "no registered lineup source for this festival" }, 404);
  const force = c.req.query("force") === "true";
  const result = await ingestFestival(c.env, target, undefined, undefined, { force });
  return c.json(result);
});

// R11.4 — Usage metrics + free-tier runway (DEC-057c): real users + R2 + first-party activity,
// with exact platform figures surfaced honestly as "locked" until a Cloudflare Analytics token is set.
admin.get("/metrics", async (c) => {
  const metrics = await getMetrics(c.env.DB, new Date().toISOString());
  return c.json(metrics);
});

admin.get("/users", async (c) => {
  const users = await listAllUsers(c.env.DB);
  return c.json({ users });
});

// R11.1b — Lineup & timetable dashboard: documented source + per-stage health for one festival.
admin.get("/festivals/:id/lineup", async (c) => {
  const dashboard = await getLineupDashboard(c.env.DB, c.req.param("id"));
  if (!dashboard) return c.json({ error: "festival not found" }, 404);
  return c.json(dashboard);
});

// R11.2 — Per-festival data-source registry (DEC-057a): where the data comes from + how it's
// captured, with the operational lineup_source surfaced read-only for cross-checking.
admin.get("/festivals/:id/data-source", async (c) => {
  const dto = await getDataSource(c.env.DB, c.req.param("id"));
  return c.json(dto);
});

admin.put("/festivals/:id/data-source", async (c) => {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const input = readDataSourceInput(body);
  await upsertDataSource(c.env.DB, c.req.param("id"), input, new Date().toISOString());
  const dto = await getDataSource(c.env.DB, c.req.param("id"));
  return c.json(dto);
});

// R11.3 — Festival-suggestions inbox (DEC-055): most-requested first.
admin.get("/festival-suggestions", async (c) => {
  const suggestions = await listFestivalSuggestions(c.env.DB);
  return c.json({ suggestions });
});

// R11.3 — move a suggestion through new → planned → live / declined.
admin.patch("/festival-suggestions/:id", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { status?: unknown } | null;
  if (!isSuggestionStatus(body?.status)) {
    return c.json({ error: "invalid status" }, 400);
  }
  const ok = await updateSuggestionStatus(c.env.DB, c.req.param("id"), body.status, new Date().toISOString());
  if (!ok) return c.json({ error: "suggestion not found" }, 404);
  return c.json({ ok: true, status: body.status });
});

// R11.5 — Live test command console (DEC-057d). Inject synthetic is_test members + drive their
// presence through the real pipeline; refuse non-test users; purge wipes every test entity.
admin.get("/test/groups", async (c) => {
  const groups = await listTestableGroups(c.env.DB);
  return c.json({ groups });
});

admin.get("/test/festivals/:id/stages", async (c) => {
  const stages = await getInjectableStages(c.env.DB, c.req.param("id"));
  return c.json({ stages });
});

admin.get("/test/groups/:id/members", async (c) => {
  const members = await listTestMembers(c.env.DB, c.req.param("id"));
  return c.json({ members });
});

admin.post("/test/groups/:id/members", async (c) => {
  const groupId = c.req.param("id");
  const body = (await c.req.json().catch(() => ({}))) as { name?: string; color?: string; stageId?: string };
  const nowIso = new Date().toISOString();
  const member = await spawnTestMember(c.env.DB, groupId, nowIso, body.name, body.color);
  if (!member) return c.json({ error: "group not found" }, 404);
  let injected = false;
  if (typeof body.stageId === "string" && body.stageId) {
    const result = await injectStageFix(c.env.DB, member.userId, groupId, body.stageId, nowIso);
    injected = result.ok;
    if (result.ok) await notifyGroup(c.env, groupId, "presence");
  }
  return c.json({ member, injected }, 201);
});

admin.post("/test/members/:userId/inject", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { groupId?: string; stageId?: string };
  if (!body.groupId || !body.stageId) return c.json({ error: "groupId and stageId are required" }, 400);
  const result = await injectStageFix(c.env.DB, c.req.param("userId"), body.groupId, body.stageId, new Date().toISOString());
  if (!result.ok) return c.json({ error: result.reason ?? "inject failed" }, 400);
  await notifyGroup(c.env, body.groupId, "presence");
  return c.json({ ok: true });
});

admin.post("/test/purge", async (c) => {
  const result = await purgeTestData(c.env.DB);
  return c.json(result);
});

// Manual "re-import everything" trigger for dev/ops — iterates every registered festival (DEC-063).
admin.post("/ingest", async (c) => {
  const results = await ingestAllFestivals(c.env);
  return c.json({ results });
});

// List all guide editions (for admin edition selector).
admin.get("/guide-editions", async (c) => {
  const editions = await listGuideEditions(c.env.DB);
  c.header("Cache-Control", "no-store");
  return c.json({ editions });
});

// Serve prototype HTML files behind admin auth — no public access to draft content.
admin.get("/prototypes/:id", (c) => {
  const id = c.req.param("id");
  const html = PROTOTYPES[id];
  if (!html) return c.json({ error: "prototype not found (a or b)" }, 404);
  c.header("Content-Type", "text/html; charset=utf-8");
  c.header("Cache-Control", "no-store, no-cache, must-revalidate");
  c.header("X-Robots-Tag", "noindex, nofollow");
  return c.body(html);
});

// Admin guide preview — returns ALL articles including drafts (for Julio's review).
// Cache-Control: no-store ensures no browser/CDN/SW caching of draft content.
admin.get("/guides/:editionSlug", async (c) => {
  const editionSlug = c.req.param("editionSlug");
  const edition = await getGuideEdition(c.env.DB, editionSlug);

  // ETag allows 304 on admin refresh (1 query instead of 5).
  // Admin shows ALL articles (includeAll), so expiry bucketing is not needed —
  // only revision matters. Draft edits bump revision.
  if (edition) {
    const etag = `"admin-guide-${editionSlug}-r${edition.revision}"`;
    if (etagMatches(c.req.header("if-none-match"), etag)) {
      return new Response(null, { status: 304 });
    }
    const catalog = await buildPublicCatalog(c.env.DB, editionSlug, { includeAll: true, edition });
    c.header("Cache-Control", "no-store, no-cache, must-revalidate");
    c.header("ETag", etag);
    return c.json(catalog ?? { categories: [], articles: [], sources: {} });
  }

  c.header("Cache-Control", "no-store, no-cache, must-revalidate");
  return c.json({ categories: [], articles: [], sources: {} });
});

// ---------------------------------------------------------------------------
// Create a new guide article (Patch A — DEC-xxx)
// ---------------------------------------------------------------------------

/** Max body bytes for guide article PUT/POST — covers all fields + 100KB template payload. */
const MAX_GUIDE_BODY_BYTES = 200_000;

/** Max body bytes for fragment PATCH — single block edit. */
const MAX_FRAGMENT_BODY_BYTES = 50_000;

// Slug format: lowercase alphanumeric + hyphens, starts/ends with alphanumeric, 2-100 chars.
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;
const VALID_SUMMARY_KINDS = new Set(["official", "julio", "community", "historical", "practical"]);

/** Create a new guide article — always starts as draft, never auto-published. */
admin.post("/guides/:editionSlug/articles", async (c) => {
  const editionSlug = c.req.param("editionSlug");
  const bounded = await readBoundedBody(c.req.raw, MAX_GUIDE_BODY_BYTES);
  if (!bounded.ok) return c.json({ error: "request body too large" }, 413);

  const body = (() => {
    try { return JSON.parse(bounded.body) as Record<string, unknown>; }
    catch { return null; }
  })();
  if (!body) return c.json({ error: "invalid JSON body" }, 400);

  // --- Read and validate required fields ---
  const str = (k: string): string | undefined =>
    typeof body[k] === "string" ? (body[k] as string).trim() : undefined;

  const slug = str("slug");
  const titleEn = str("titleEn");
  const titlePt = str("titlePt");
  const categoryId = str("categoryId");

  if (!slug) return c.json({ error: "slug is required" }, 400);
  if (!titleEn) return c.json({ error: "titleEn is required" }, 400);
  if (!titlePt) return c.json({ error: "titlePt is required" }, 400);
  if (!categoryId) return c.json({ error: "categoryId is required" }, 400);

  if (slug.length < 2 || !SLUG_RE.test(slug)) {
    return c.json({
      error: "invalid slug: must be 2-100 chars, lowercase a-z/0-9/hyphens, start and end with alphanumeric",
    }, 400);
  }

  // --- Read optional fields with safe defaults ---
  const summaryEn = str("summaryEn") ?? "";
  const summaryPt = str("summaryPt") ?? "";
  const summaryKind = str("summaryKind") ?? "practical";
  const actionId = str("actionId") ?? "read";

  if (!VALID_SUMMARY_KINDS.has(summaryKind)) {
    return c.json({ error: `invalid summaryKind: must be one of ${[...VALID_SUMMARY_KINDS].join(", ")}` }, 400);
  }

  // --- Optional template (validated if provided) ---
  const templateType = body.templateType === null ? null
    : typeof body.templateType === "string" ? body.templateType.trim() || null
    : null;
  const templatePayload = body.templatePayload === null ? null
    : typeof body.templatePayload === "string" ? body.templatePayload.trim() || null
    : null;

  if (templateType && !templatePayload) {
    return c.json({ error: "templatePayload is required when templateType is set" }, 400);
  }
  if (!templateType && templatePayload) {
    return c.json({ error: "templateType is required when templatePayload is set" }, 400);
  }
  if (templateType) {
    if (!isValidTemplateType(templateType)) {
      return c.json({ error: `invalid templateType: "${templateType}"` }, 400);
    }
    if (templatePayload) {
      const sizeCheck = validatePayloadSize(templatePayload);
      if (!sizeCheck.ok) return c.json({ error: "template payload too large" }, 400);
      if (templateType !== "custom") {
        const domainResult = validateTemplatePayload(templateType, templatePayload);
        if (!domainResult.ok) {
          return c.json({
            error: "invalid template payload",
            details: domainResult.errors,
          }, 400);
        }
      }
    }
  }

  // --- Atomic create: ensure edition → validate category → INSERT ONLY ---
  const nowIso = new Date().toISOString();

  // 1. Ensure guide_edition exists (INSERT ON CONFLICT DO NOTHING → safe for concurrent calls).
  //    Must happen BEFORE article INSERT to satisfy FK constraint.
  try {
    await ensureGuideEdition(c.env.DB, editionSlug, "admin", nowIso);
  } catch (err: unknown) {
    console.error("[admin] ensureGuideEdition error:", err instanceof Error ? err.message : String(err));
    return c.json({ error: "failed to initialize edition" }, 500);
  }

  // 2. Validate category exists for this edition.
  //    For virgin editions, bootstrap a "General" category first.
  const catExists = await categoryExistsForEdition(c.env.DB, editionSlug, categoryId);
  if (!catExists) {
    if (categoryId === "general") {
      await ensureDefaultCategory(c.env.DB, editionSlug);
    } else {
      return c.json({
        error: `category "${categoryId}" does not exist for edition "${editionSlug}"`,
      }, 400);
    }
  }

  // 3. INSERT-only (ON CONFLICT DO NOTHING) — eliminates TOCTOU race.
  const article: GuideArticle = {
    slug,
    editionSlug,
    revision: 1,
    categoryId,
    titleEn,
    titlePt,
    summaryEn,
    summaryPt,
    summaryKind: summaryKind as FactKind,
    summaryStatus: "draft",
    keywords: null,
    relatedSlug: null,
    nextSlug: null,
    actionId,
    sourcePage: 0,
    aliasesJson: "[]",
    sourceIdsJson: "[]",
    calloutKind: null,
    calloutTitleEn: null,
    calloutTitlePt: null,
    calloutTextEn: null,
    calloutTextPt: null,
    pageContentEn: null,
    pageContentPt: null,
    createdAtUtc: nowIso,
    updatedAtUtc: nowIso,
    validUntil: null,
    templateType: templateType ?? null,
    templatePayload: templatePayload ?? null,
  };

  let inserted: boolean;
  try {
    inserted = await insertArticleOnly(c.env.DB, article);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[admin] insertArticleOnly error:", msg);
    return c.json({ error: "failed to create article" }, 500);
  }

  if (!inserted) {
    return c.json({ error: `article "${slug}" already exists in edition "${editionSlug}"` }, 409);
  }

  // 4. Bump edition revision only after successful insert.
  //    Preserves source_hash from ingest (admin edits don't overwrite it).
  try {
    await bumpEditionRevision(c.env.DB, editionSlug, nowIso);
  } catch {
    console.error("[admin] edition revision bump failed for", editionSlug);
  }

  return c.json({ article }, 201);
});

// ---------------------------------------------------------------------------
// Clone template from another edition's article (Patch B — DEC-xxx)
// ---------------------------------------------------------------------------

/** Clone ONLY templateType + templatePayload from a source article to a target.
 *  Does NOT copy: title, summary, evidence, sources, dates, status, or any factual content.
 *  Target stays at its current status (but content-field edit demotes approved → review). */
admin.post("/guides/:editionSlug/articles/:articleSlug/clone-template", async (c) => {
  const targetEdition = c.req.param("editionSlug");
  const targetSlug = c.req.param("articleSlug");

  const bounded = await readBoundedBody(c.req.raw, 2_000);
  if (!bounded.ok) return c.json({ error: "request body too large" }, 413);

  const body = (() => {
    try { return JSON.parse(bounded.body) as Record<string, unknown>; }
    catch { return null; }
  })();
  if (!body) return c.json({ error: "invalid JSON body" }, 400);

  const sourceEdition = typeof body.sourceEdition === "string" ? body.sourceEdition.trim() : null;
  const sourceSlug = typeof body.sourceSlug === "string" ? body.sourceSlug.trim() : null;
  const expectedRevision = typeof body.expectedRevision === "number" && Number.isInteger(body.expectedRevision) && body.expectedRevision > 0
    ? body.expectedRevision : null;

  if (!sourceEdition) return c.json({ error: "sourceEdition is required" }, 400);
  if (!sourceSlug) return c.json({ error: "sourceSlug is required" }, 400);
  if (expectedRevision === null) return c.json({ error: "expectedRevision (positive integer) is required" }, 400);

  // Fetch source article
  const source = await getArticle(c.env.DB, sourceEdition, sourceSlug);
  if (!source) return c.json({ error: `source article "${sourceSlug}" not found in edition "${sourceEdition}"` }, 404);

  // Source must have a template to clone
  if (!source.templateType || !source.templatePayload) {
    return c.json({ error: "source article has no template to clone" }, 400);
  }

  // Cross-edition safety: refuse to clone from non-approved source (draft/review may contain
  // unverified facts). Only approved or retired articles have been editorially reviewed.
  if (sourceEdition !== targetEdition) {
    const safeStatuses = new Set(["approved", "retired"]);
    if (!safeStatuses.has(source.summaryStatus)) {
      return c.json({
        error: `cross-edition clone requires approved source (source is "${source.summaryStatus}")`,
      }, 400);
    }
  }

  // Rekey storageKey in checklist payloads to prevent cross-edition localStorage collisions.
  // The storageKey in the source payload embeds the source edition slug — replace with target.
  let clonedPayload = source.templatePayload;
  if (source.templateType === "checklist") {
    try {
      const parsed = JSON.parse(source.templatePayload) as { storageKey?: string; [k: string]: unknown };
      if (parsed.storageKey) {
        // Replace source edition prefix with target edition in storageKey
        const targetKey = `${targetEdition}-${targetSlug}`;
        clonedPayload = JSON.stringify({ ...parsed, storageKey: targetKey });
      }
    } catch {
      // If payload is unparseable, clone as-is (validation on the target update will catch issues)
    }
  }

  // Apply ONLY templateType + cloned templatePayload to target via existing CAS update
  const result = await updateArticleRevision(
    c.env.DB,
    targetEdition,
    targetSlug,
    { templateType: source.templateType, templatePayload: clonedPayload },
    expectedRevision,
    new Date().toISOString(),
  );

  if (!result.ok) {
    if (result.reason === "not_found") return c.json({ error: "target article not found" }, 404);
    if (result.reason === "conflict") return c.json({ error: "revision conflict", expectedRevision }, 409);
    return c.json({ error: "invalid transition" }, 400);
  }

  return c.json({
    article: result.article,
    clonedFrom: { edition: sourceEdition, slug: sourceSlug, type: source.templateType },
  });
});

function readExpectedRevision(body: Record<string, unknown> | null): number | null {
  const v = body?.expectedRevision;
  return typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null;
}

function readArticleRevisionPatch(body: Record<string, unknown> | null): ArticleRevisionPatch {
  if (!body) return {};
  const str = (k: string): string | undefined => (typeof body[k] === "string" ? body[k] : undefined);
  const patch: ArticleRevisionPatch = {};
  const categoryId = str("categoryId");
  if (categoryId !== undefined) patch.categoryId = categoryId;
  const titleEn = str("titleEn");
  if (titleEn !== undefined) patch.titleEn = titleEn;
  const titlePt = str("titlePt");
  if (titlePt !== undefined) patch.titlePt = titlePt;
  const summaryEn = str("summaryEn");
  if (summaryEn !== undefined) patch.summaryEn = summaryEn;
  const summaryPt = str("summaryPt");
  if (summaryPt !== undefined) patch.summaryPt = summaryPt;
  const keywords = str("keywords");
  if (keywords !== undefined) patch.keywords = keywords;
  if (body.relatedSlug === null || typeof body.relatedSlug === "string") patch.relatedSlug = body.relatedSlug as string | null;
  if (body.nextSlug === null || typeof body.nextSlug === "string") patch.nextSlug = body.nextSlug as string | null;
  const actionId = str("actionId");
  if (actionId !== undefined) patch.actionId = actionId;
  const aliasesJson = str("aliasesJson");
  if (aliasesJson !== undefined) patch.aliasesJson = aliasesJson;
  const sourceIdsJson = str("sourceIdsJson");
  if (sourceIdsJson !== undefined) patch.sourceIdsJson = sourceIdsJson;
  if (body.calloutKind === null || typeof body.calloutKind === "string") {
    patch.calloutKind = body.calloutKind as ArticleRevisionPatch["calloutKind"];
  }
  const calloutTitleEn = str("calloutTitleEn");
  if (calloutTitleEn !== undefined) patch.calloutTitleEn = calloutTitleEn;
  const calloutTitlePt = str("calloutTitlePt");
  if (calloutTitlePt !== undefined) patch.calloutTitlePt = calloutTitlePt;
  const calloutTextEn = str("calloutTextEn");
  if (calloutTextEn !== undefined) patch.calloutTextEn = calloutTextEn;
  const calloutTextPt = str("calloutTextPt");
  if (calloutTextPt !== undefined) patch.calloutTextPt = calloutTextPt;
  const pageContentEn = str("pageContentEn");
  if (pageContentEn !== undefined) patch.pageContentEn = pageContentEn;
  const pageContentPt = str("pageContentPt");
  if (pageContentPt !== undefined) patch.pageContentPt = pageContentPt;
  const summaryKind = str("summaryKind");
  if (summaryKind !== undefined) patch.summaryKind = summaryKind as ArticleRevisionPatch["summaryKind"];
  if (body.validUntil === null || typeof body.validUntil === "string") {
    patch.validUntil = body.validUntil as string | null;
  }
  if (body.templateType === null || typeof body.templateType === "string") {
    patch.templateType = body.templateType as string | null;
  }
  if (body.templatePayload === null || typeof body.templatePayload === "string") {
    patch.templatePayload = body.templatePayload as string | null;
  }
  return patch;
}

admin.put("/guides/:editionSlug/articles/:articleSlug", async (c) => {
  // Bounded streaming: abort as soon as limit is exceeded (never buffers full oversized body).
  const bounded = await readBoundedBody(c.req.raw, MAX_GUIDE_BODY_BYTES);
  if (!bounded.ok) return c.json({ error: "request body too large" }, 413);
  const body = (() => { try { return JSON.parse(bounded.body) as Record<string, unknown>; } catch { return null; } })();
  const expectedRevision = readExpectedRevision(body);
  if (expectedRevision === null) return c.json({ error: "expectedRevision (positive integer) is required" }, 400);

  let result: Awaited<ReturnType<typeof updateArticleRevision>>;
  try {
    result = await updateArticleRevision(
      c.env.DB,
      c.req.param("editionSlug"),
      c.req.param("articleSlug"),
      readArticleRevisionPatch(body),
      expectedRevision,
      new Date().toISOString(),
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[admin] updateArticleRevision error:", msg);
    return c.json({ error: "internal error" }, 500);
  }
  if (!result.ok) {
    if (result.reason === "not_found") return c.json({ error: "article not found" }, 404);
    if (result.reason === "invalid_transition") return c.json({ error: "invalid field value" }, 400);
    return c.json({ error: "revision conflict", expectedRevision }, 409);
  }
  return c.json({ article: result.article });
});

// Patch a single fragment (block) by sort_order — for editorial corrections.
// CAS-guarded via expectedRevision on the parent article.
admin.put("/guides/:editionSlug/articles/:articleSlug/fragments/:sortOrder", async (c) => {
  const bounded = await readBoundedBody(c.req.raw, MAX_FRAGMENT_BODY_BYTES);
  if (!bounded.ok) return c.json({ error: "request body too large" }, 413);
  const body = (() => { try { return JSON.parse(bounded.body) as Record<string, unknown>; } catch { return null; } })();
  const expectedRevision = readExpectedRevision(body);
  if (expectedRevision === null) return c.json({ error: "expectedRevision (positive integer) is required" }, 400);

  const sortOrder = parseInt(c.req.param("sortOrder"), 10);
  if (isNaN(sortOrder) || sortOrder < 0) return c.json({ error: "invalid sortOrder" }, 400);

  const str = (k: string): string | undefined => (body && typeof body[k] === "string" ? body[k] as string : undefined);
  const result = await patchFragment(
    c.env.DB,
    c.req.param("editionSlug"),
    c.req.param("articleSlug"),
    sortOrder,
    {
      textEn: str("textEn"), textPt: str("textPt"),
      headingEn: str("headingEn"), headingPt: str("headingPt"),
      status: str("status") as import("./guideRepo").FragmentPatch["status"],
      kind: str("kind"),
      sourceIdsJson: str("sourceIdsJson"),
    },
    expectedRevision,
    new Date().toISOString(),
  );
  if (!result.ok) {
    if (result.reason === "not_found") return c.json({ error: "fragment not found" }, 404);
    if (result.reason === "invalid_transition") return c.json({ error: "invalid status transition" }, 422);
    return c.json({ error: "revision conflict", expectedRevision }, 409);
  }
  return c.json({ ok: true, revision: result.revision });
});

// Append-only, authenticated and idempotent editorial staging. Keep this route
// above the generic :operation route so "fragments" is not treated as an operation.
admin.post("/guides/:editionSlug/articles/:articleSlug/fragments", async (c) => {
  const bounded = await readBoundedBody(c.req.raw, MAX_FRAGMENT_BODY_BYTES);
  if (!bounded.ok) return c.json({ error:"request body too large" },413);
  const body = (() => { try { return JSON.parse(bounded.body) as Record<string,unknown>; } catch { return null; } })();
  const expectedRevision = readExpectedRevision(body);
  if (!body || Array.isArray(body) || expectedRevision === null) return c.json({ error:"expectedRevision is required" },400);
  const fields = new Set(["id","expectedRevision","kind","textEn","textPt","headingEn","headingPt","sourceIdsJson","verifiedAtUtc","validUntil"]);
  if (Object.keys(body).some((k)=>!fields.has(k))) return c.json({ error:"unknown or prohibited field" },400);
  const optional = (k:string) => body[k]===undefined || body[k]===null || typeof body[k] === "string";
  if (typeof body.id !== "string" || typeof body.kind !== "string" ||
      typeof body.textEn !== "string" || typeof body.textPt !== "string" ||
      typeof body.sourceIdsJson !== "string" ||
      !["headingEn","headingPt","verifiedAtUtc","validUntil"].every(optional)) {
    return c.json({ error:"invalid fragment fields" },400);
  }
  const result = await appendFragment(c.env.DB,c.req.param("editionSlug"),c.req.param("articleSlug"),{
    id:body.id,kind:body.kind as FactKind,textEn:body.textEn,textPt:body.textPt,
    headingEn:(body.headingEn as string | null | undefined) ?? null,
    headingPt:(body.headingPt as string | null | undefined) ?? null,
    sourceIdsJson:body.sourceIdsJson,
    verifiedAtUtc:(body.verifiedAtUtc as string | null | undefined) ?? null,
    validUntil:(body.validUntil as string | null | undefined) ?? null,
  },expectedRevision,new Date().toISOString());
  if (!result.ok) {
    if (result.reason==="not_found") return c.json({ error:"article not found" },404);
    if (result.reason==="invalid_transition") return c.json({ error:"invalid fragment fields or sources" },422);
    return c.json({ error:"revision or idempotency conflict",expectedRevision },409);
  }
  return c.json(result,result.replayed?200:201);
});

admin.post("/guides/:editionSlug/articles/:articleSlug/fragments/:id/rollback", async (c) => {
  const bounded = await readBoundedBody(c.req.raw,MAX_FRAGMENT_BODY_BYTES);
  if (!bounded.ok) return c.json({ error:"request body too large" },413);
  const body = (()=>{try{return JSON.parse(bounded.body) as Record<string,unknown>;}catch{return null;}})();
  const expectedRevision=readExpectedRevision(body);
  const id=c.req.param("id");
  if (expectedRevision===null || !/^append_[A-Za-z0-9_-]{12,72}$/.test(id)) return c.json({ error:"invalid rollback request" },400);
  const result=await rollbackAppendedFragment(c.env.DB,c.req.param("editionSlug"),c.req.param("articleSlug"),id,expectedRevision,new Date().toISOString());
  if (!result.ok) {
    if (result.reason==="not_found") return c.json({ error:"fragment not found" },404);
    if (result.reason==="invalid_transition") return c.json({ error:"only review fragments can be rolled back" },422);
    return c.json({ error:"revision conflict",expectedRevision },409);
  }
  return c.json(result);
});

const GUIDE_OPS = new Set(["approve", "retire", "restore"]);

admin.post("/guides/:editionSlug/articles/:articleSlug/:operation", async (c) => {
  const operation = c.req.param("operation");
  if (!GUIDE_OPS.has(operation)) return c.json({ error: "invalid operation" }, 400);

  const bounded = await readBoundedBody(c.req.raw, MAX_FRAGMENT_BODY_BYTES);
  if (!bounded.ok) return c.json({ error: "request body too large" }, 413);
  const body = (() => { try { return JSON.parse(bounded.body) as Record<string, unknown>; } catch { return null; } })();
  const expectedRevision = readExpectedRevision(body);
  if (expectedRevision === null) return c.json({ error: "expectedRevision (positive integer) is required" }, 400);

  const result = await setArticleStatus(
    c.env.DB,
    c.req.param("editionSlug"),
    c.req.param("articleSlug"),
    operation as "approve" | "retire" | "restore",
    expectedRevision,
    new Date().toISOString(),
  );
  if (!result.ok) {
    if (result.reason === "not_found") return c.json({ error: "article not found" }, 404);
    if (result.reason === "invalid_transition") {
      return c.json({ error: `cannot ${operation} from current status` }, 400);
    }
    return c.json({ error: "revision conflict", expectedRevision }, 409);
  }
  return c.json({ article: result.article });
});

// ---------------------------------------------------------------------------
// Evidence — INSERT-only endpoint for adding source references to an edition.
// Never overwrites or replaces existing evidence records.
// ---------------------------------------------------------------------------

/** Max body bytes for a single evidence insert. */
const MAX_EVIDENCE_BODY_BYTES = 10_000;

admin.post("/guides/:editionSlug/evidence", async (c) => {
  const bounded = await readBoundedBody(c.req.raw, MAX_EVIDENCE_BODY_BYTES);
  if (!bounded.ok) return c.json({ error: "request body too large" }, 413);
  const body = (() => { try { return JSON.parse(bounded.body) as Record<string, unknown>; } catch { return null; } })();
  if (!body || Array.isArray(body)) return c.json({ error: "invalid JSON body" }, 400);

  const allowed = new Set(["id", "url", "titleEn", "titlePt", "publisher", "checkedAtUtc", "validUntil"]);
  if (Object.keys(body).some((k) => !allowed.has(k))) return c.json({ error: "unknown field" }, 400);
  if (typeof body.id !== "string" || typeof body.url !== "string") {
    return c.json({ error: "id (string) and url (HTTPS string) are required" }, 400);
  }

  const result = await insertEvidence(c.env.DB, c.req.param("editionSlug"), {
    id: body.id,
    url: body.url,
    titleEn: (body.titleEn as string | null | undefined) ?? null,
    titlePt: (body.titlePt as string | null | undefined) ?? null,
    publisher: (body.publisher as string | null | undefined) ?? null,
    checkedAtUtc: (body.checkedAtUtc as string | null | undefined) ?? null,
    validUntil: (body.validUntil as string | null | undefined) ?? null,
  });

  if (!result.ok) {
    if (result.reason === "edition_not_found") return c.json({ error: "edition not found" }, 404);
    if (result.reason === "conflict") return c.json({ error: "evidence id already exists with different content", id: body.id }, 409);
    return c.json({ error: "invalid input — id must match s\\d{3,5}, url must be HTTPS, lengths within limits" }, 400);
  }
  if (result.replay) {
    return c.json({ evidence: result.evidence, replay: true }, 200);
  }
  return c.json({ evidence: result.evidence }, 201);
});

// R11.1c — load a festival's current map for the editor (null when none is published yet).
admin.get("/festivals/:id/map", async (c) => {
  const map = await getFestivalMap(c.env.DB, c.req.param("id"));
  return c.json({ map });
});

// R11.1c — upload a base raster (night/day) for a festival to R2 (DEC-059/064). Raw image body +
// content-type header; returns the absolute media URL to store as the base key. Operator-only.
admin.post("/festivals/:id/map-asset", async (c) => {
  const festivalId = c.req.param("id");
  const slot = c.req.query("slot") === "day" ? "day" : "night";
  const contentType = c.req.header("content-type") ?? "";
  const ext = MEDIA_CONTENT_TYPES[contentType];
  if (!ext) return c.json({ error: "unsupported image type — use PNG, JPEG or WebP" }, 415);

  const body = await c.req.arrayBuffer();
  if (body.byteLength === 0) return c.json({ error: "empty image" }, 400);
  if (body.byteLength > MAX_MAP_BASE_BYTES) return c.json({ error: "image too large (max 4 MB)" }, 413);

  const key = `map/${festivalId}/${slot}-${Date.now()}.${ext}`;
  await putImage(c.env, key, body, contentType);
  const url = `${new URL(c.req.url).origin}/media/${key}`;
  return c.json({ ok: true, slot, key, url }, 201);
});

// Publish/replace a festival's map asset registry (DEC-040). Body = the map publish payload
// (asset slug + base keys + the engine transform doc). Used by the local publish step + map editor.
admin.post("/festivals/:id/map", async (c) => {
  const festivalId = c.req.param("id");
  const body = (await c.req.json().catch(() => null)) as FestivalMapInput | null;
  if (!body?.assetSlug || !body?.baseNightKey || !body?.baseDayKey || !body?.transform) {
    return c.json({ error: "invalid map payload" }, 400);
  }
  const transformErrors = validateMapTransform(body.transform);
  if (transformErrors.length > 0) {
    return c.json({ error: "Transform validation failed", details: transformErrors }, 400);
  }
  // Optimistic locking: if the client sends expectedRevision, use CAS to prevent lost updates.
  // Without expectedRevision, fall back to auto-increment (backward compatible with scripts/CLI).
  const current = await getFestivalMap(c.env.DB, festivalId);
  const nowIso = new Date().toISOString();

  // CAS paths: expectedRevision distinguishes null / number / undefined
  // null  → "first save, no row should exist" (INSERT ON CONFLICT DO NOTHING)
  // number → "row exists at exactly this revision" (UPDATE WHERE revision = X)
  // undefined → legacy auto-increment (backward compat for scripts/CLI)

  if (body.expectedRevision === null) {
    // First-save path: client loaded a blank editor, expects no row.
    if (current) {
      return c.json({
        error: "conflict",
        message: `Map was created by another editor (revision ${current.revision}). Reload and retry.`,
        currentRevision: current.revision,
      }, 409);
    }
    const inserted = await casInsertFestivalMap(c.env.DB, festivalId, body, nowIso);
    if (!inserted) {
      // Ultra-tight race: row appeared between the SELECT and INSERT — re-read and 409.
      const fresh = await getFestivalMap(c.env.DB, festivalId);
      return c.json({
        error: "conflict",
        message: `Map was created by another editor (revision ${fresh?.revision ?? 1}). Reload and retry.`,
        currentRevision: fresh?.revision ?? 1,
      }, 409);
    }
    return c.json({ ok: true, festivalId, revision: 1 });
  }

  if (typeof body.expectedRevision === "number") {
    // CAS update: row must exist and match this exact revision.
    const newRevision = body.expectedRevision + 1;
    const applied = current
      ? await casUpdateFestivalMap(c.env.DB, festivalId, body, body.expectedRevision, newRevision, nowIso)
      : false;
    if (!applied) {
      return c.json({
        error: "conflict",
        message: `Map was modified (expected revision ${body.expectedRevision}, current is ${current?.revision ?? "unknown"}). Reload and retry.`,
        currentRevision: current?.revision ?? null,
      }, 409);
    }
    return c.json({ ok: true, festivalId, revision: newRevision });
  }

  // Legacy path: auto-increment (no CAS)
  const revision = body.revision ?? (current?.revision ?? 0) + 1;
  await upsertFestivalMap(c.env.DB, festivalId, { ...body, revision }, nowIso);
  return c.json({ ok: true, festivalId, revision });
});

// R11.1c POIs (DEC-065). List + replace-set the points of interest the client drops on the map
// (toilets/water/food/medical/exits…). The editor saves the whole set at once, like the map doc.
admin.get("/festivals/:id/pois", async (c) => {
  const pois = await listPois(c.env.DB, c.req.param("id"));
  return c.json({ pois });
});

admin.put("/festivals/:id/pois", async (c) => {
  const inputs = readPoiInputs(await c.req.json().catch(() => null));
  const count = await replacePois(c.env.DB, c.req.param("id"), inputs);
  return c.json({ ok: true, count });
});

// R11.1c travel-time matrix (DEC-065). Operator-curated walking minutes between stages; the client
// prefers a stored pair over the live coord estimate (DEC-011). Replace-set, deduped per directed pair.
admin.get("/festivals/:id/travel-times", async (c) => {
  const times = await listTravelTimes(c.env.DB, c.req.param("id"));
  return c.json({ times });
});

admin.put("/festivals/:id/travel-times", async (c) => {
  const inputs = readTravelTimeInputs(await c.req.json().catch(() => null));
  const count = await replaceTravelTimes(c.env.DB, c.req.param("id"), inputs);
  return c.json({ ok: true, count });
});
