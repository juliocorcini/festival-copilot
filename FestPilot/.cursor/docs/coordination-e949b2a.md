# Build Coordination — HEAD 4e14a36 (was e949b2a)

**Date:** 2026-12-26
**SHA:** `4e14a36` (previous frozen: `e949b2a`)
**Code unfrozen for 2 blockers:** `458bdda` (ETag namespace + SW MapScreen) + `4e14a36` (docs)
**Re-freeze after:** Rebuild needed. Docker restart picks up new code via volume mount.

## Build Artifacts

| Artifact | Location | Build ID / Hash |
|----------|----------|-----------------|
| Web build | `FestPilot/web/dist/` | `index-T7M82OWg.js` (391KB) |
| Vendor chunk | `dist/assets/vendor-q2BJUd21.js` | 165KB (modulepreload) |
| GuideScreen | `dist/assets/GuideScreen-BM-1jKdO.js` | 144KB (warmed by warmCriticalChunks) |
| TemplateRenderer | `dist/assets/TemplateRenderer-DVfozQyN.js` | 43KB (warmed by warmCriticalChunks) |
| Server | Docker festpilot-api (bookworm) | Bundle `dev-YIuTJF` (04:10 UTC) |
| Migration | `0022_app_group_revision.sql` | ✅ Applied to local D1 |
| Total JS chunks | 73 files | 15MB dist |

## Runtime Environment (validated 2026-12-26 04:18 UTC)

| Service | Port | Runtime | Status |
|---------|------|---------|--------|
| Web (Vite preview) | 4173 | Static dist (T7M82OWg) | ✅ Running |
| Web (Vite preview #2) | 4174 | Static dist (T7M82OWg) | ✅ Running |
| API (Wrangler dev) | 8787 | Docker node:20-bookworm + wrangler@3 | ✅ Running |

**How it works:** The API runs inside a Docker container (`festpilot-api`) with
`node:20-bookworm` which has GLIBC ≥2.31 compatible with the wrangler/workerd bundled binary.
The host WSL (Ubuntu 20.04, GLIBC 2.31) cannot run wrangler directly — but the Docker container
bypasses this by using its own GLIBC. The source is volume-mounted at `/app/server/`.

**Code verification (04:18 UTC):**
- Bundle `dev-YIuTJF` compiled from HEAD `e949b2a` sources ✅
- `untagged_evicted` in bundle ✅ (P0 socket revocation)
- `revisionEtag` in bundle (10 occurrences) ✅ (ETag revision)
- `bumpGroupRevision` in bundle (4 occurrences) ✅
- Close codes 4001 (revoked) + 4002 (untagged_evicted) ✅

## Seed State (local D1)

| Edition | Approved | Drafts | Total |
|---------|----------|--------|-------|
| BR27 (tomorrowland-brasil-2027) | 52 | 6 | 58 |
| BR28 (synthetic) | 5 | 0 | 5 |
| BE (tomorrowland-belgium-2026) | 3 | 0 | 3 |

Draft slugs (NEVER approved): budget, gru-shuttle, lineup, lockers, metro-night, tent-rental

## Test Slots (sequential, no concurrency)

| Slot | Agent | Tests | Depends on |
|------|-------|-------|------------|
| 1 | Main | ✅ DONE — Build web, API running, migration applied, seed verified | — |
| 2 | A | 5-client revoke/rejoin/reconnect/logout/token expiry | ✅ Slot 1 done |
| 3 | SW | Cold52 no-previsit + manifest/staging cleanup | ✅ Slot 1 done |
| 4 | B | 50 E2E (public 40 + admin 10) + 170 PNG | ✅ Slot 1 done |
| 5 | Editorial | 25+4 parity + visual | ✅ Slot 1 done |

## D1 Instrumentation

Instrument rows_read per request type:
- GET 200 vs GET 304 (revision-matched)
- POST/PUT/DELETE mutations (includes bumpGroupRevision)
- Revocation (leaveGroup + closeUserSocket + notifyGroup)
- Presence (no ETag, volatile)

## Environment Status — RESOLVED

**GLIBC 2.31** (host WSL = Ubuntu 20.04) cannot run wrangler directly.
**WORKAROUND:** Docker container `festpilot-api` (node:20-bookworm) with its own GLIBC.
Wrangler dev runs inside the container with volume mount to `/app/server/`.

Impact (all resolved):
- ✅ Local API (8787) — running via Docker
- ✅ Migration 0022 — applied (revision column present)
- ✅ Seed — 52 approved + 6 drafts = 58 BR27 articles
- ✅ E2E tests — can target http://localhost:8787 and http://localhost:4173
- ✅ Unit tests (vitest + sql.js shim) — work fine
- ✅ Web build (vite) — works fine
- ✅ Typecheck — works fine

**D1 schema verified:** All 20 migrations applied. `app_group.revision` column present.
**Festivals in D1:** Belgium (01MAJMNEK2KRCPEY7K37XTXKN8), E2E fixtures × 2.
**Note:** BR27 festival (01MAMGJMZ5WQ6G10TEMY83VCVQ) not in D1 — articles exist under edition slug,
but group creation needs an existing festival_id from the festival table.

## Feature Verification (live tests at 04:18 UTC)

| Feature | Test | Result |
|---------|------|--------|
| ETag 200 | GET /groups/:id → `ETag: W/"g-...-r0"` | ✅ |
| ETag 304 | GET with If-None-Match → 304 | ✅ |
| ETag wrong rev | GET with wrong rev → 200 (full response) | ✅ |
| Revocation | POST leave → GET returns 404 (not 304) | ✅ |
| Non-member ETag | Revoked + old ETag → still 404 | ✅ |
| Owner access | After member leaves → owner still 200 | ✅ |
| Revision bump | create:r0 → join:r1 → leave:r3 | ✅ |
| Events 304 | If-None-Match on events endpoint | ✅ |
| Meeting-points 304 | If-None-Match on meeting-points | ✅ |
| Safety 304 | If-None-Match on safety | ✅ |
| Board 200 | Returns `Cache-Control: private, no-store` | ✅ |
| Plan 200 | Requires `day` param, returns ETag | ✅ |
| Plan history 200 | Returns ETag | ✅ |
| Presence | No ETag, `Cache-Control: private, no-store` | ✅ (correct) |

## Rules

- Token: SYNTHETIC only. `.dev.vars` prod credentials NOT used/shown.
- No shared worker restart without coordination.
- No heavy concurrency (one build, one API instance).
- CI must pass on exact SHA before any deploy consideration.
- Gates: all test slots green, D1 instrumentation reviewed.
