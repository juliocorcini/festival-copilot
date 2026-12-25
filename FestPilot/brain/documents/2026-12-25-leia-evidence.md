# LEIA Gate Evidence — Guide Phase

> **SHA:** `1027783` (remote master, pushed from `bd5e4b3`)
> **Date:** 2026-12-25
> **Runner:** Local WSL, Node 20, Vitest 2.1.9, Playwright 1.52
> **CI:** Run #86 ✅ SUCCESS — [link](https://github.com/juliocorcini/festival-copilot/actions/runs/51851781228)
> **Production:** `festpilot.pages.dev` (deployed `cd7524d`)
> **Build:** `tsc --noEmit` CLEAN, `DRY_RUN=1 npm run deploy` PASS (guard 2×OK)

---

## Summary

| Gate | Domain | Unit Tests | E2E Tests | Status |
|------|--------|-----------|-----------|--------|
| FP00 | Foundation (R3 lineup cache) | *(included in FP01's 50)* | — | ✅ |
| FP01 | Edition Catalog | **50 PASS** | — | ✅ |
| FP02 | Companion Store | **52 PASS** | — | ✅ |
| FP03 | Entry Flow | — | **17 PASS** | ✅ |
| FP04 | Guide Catalog (server) | **31 PASS** | — | ✅ |
| FP05 | Guide Search | **26 PASS** | **13 PASS** | ✅ |
| FP06 | Plan / Checklist | **55 PASS** | — | ✅ |
| FP07 | Budget / TZ / Ride | **144 PASS** | — | ✅ |
| FP08 | Offline / Privacy | **16 PASS** | **14 PASS** (sw-privacy + pwa-upgrade) | ✅ |
| FP09 | Guide Editorial (server) | **68 PASS** | **20 PASS** (admin-guide + CAS) | ✅ |
| FP10 | Golden / Regression | **7 PASS** (server audit-CAS) | **13 PASS** (smoke) | ✅ |
| — | Guard / Deploy | **26 PASS** (19 guard + 7 chain) | — | ✅ |
| **Total** | | **475 unit** | **77 tagged E2E** | **ALL ✅** |

Full regression: **955 web unit + 363 server unit + 222 E2E = 1540 total, 0 failures, 0 skips.**

---

## CI Evidence (remote)

- **GitHub Actions Run #86**: ✅ SUCCESS
- **SHA:** `1027783` (master)
- **URL:** https://github.com/juliocorcini/festival-copilot/actions/runs/51851781228
- **Steps verified:** typecheck, server build (dry-run Worker bundle), web build + guard (`DRY_RUN=1 npm run deploy`), unit tests (web + server)
- **Previous runs:** #85 (SHA `8d7ce6a`) ✅, #84 (SHA `a3c6259`) ✅

---

## Per-Gate Detail

### FP00 — Foundation (R3 lineup cache)
- **Subsection of FP01** — `lineupCache.test.tsx` lines 308-360
- **Tests:** R3 non-regression block (fetch once + share, memory cache, edition switch, two festivals) — included in FP01's 50 total
- **Gate 00 origin:** original R3 test names preserved from initial phase

### FP01 — Edition Catalog (web)
- **Files:** `domain/edition.test.ts`, `data/lineupCache.test.tsx`
- **Tests:** 50 PASS (0 fail, 0 skip)
- **Covers:** `apiEditionKey`, `guideEditionKey`, `isApiEdition`, `editionFromApi`, `guideOnlyEdition`, `migrateGuideToApi`, `resolveBySlug`, `findSlugCollisions`, `buildCatalog`, `lineupCache` (Festival > lineup > cache)
- **Key invariant:** `withTimetable=false` does NOT mean zero artists (lineup remains true)

### FP02 — Companion Store (web)
- **Files:** `data/companionStore.test.ts`, `data/editionSwitch.test.tsx`
- **Tests:** 52 PASS (0 fail, 0 skip)
- **Covers:** `progressOf`, `setActiveEdition`, `setIntent`, `setMusicState`, `setTravelState`, `setChoices`, article slugs, `switchEdition`, `clearEditionData`, `migrateEditionKey`, V1 migration
- **Key invariant:** Edition switch preserves other editions' data, migration does not overwrite existing API data

### FP03 — Entry Flow (E2E)
- **Files:** `e2e/entry.spec.js`
- **Tests:** 17 PASS (0 fail, 0 skip)
- **Covers:** Intent-based onboarding, trip CTA, squad CTA, completed-user direct access, guide public route, invalid slug recovery, deep link preservation, `?next=` intent persistence, music back button

### FP04 — Guide Catalog (server)
- **Files:** `server/test/guide-catalog.test.ts`
- **Tests:** 31 PASS (0 fail, 0 skip)
- **Covers:** Guide catalog listing, guide-only editions, slug resolution, edition merging

### FP05 — Guide Search (web + E2E)
- **Files:** `domain/guideSearch.test.ts` (unit), `e2e/guide.spec.js` (E2E)
- **Tests:** 26 unit + 13 E2E = 39 PASS
- **Covers:** Challenge table (10 keyword scenarios), normalization, ranking, deep link navigation
- **Key invariant:** 6-word correction verified, keyword search accuracy maintained

### FP06 — Plan / Checklist (web)
- **Files:** `data/checklist.test.ts`, `data/tripPhase.test.ts`, `domain/plan.test.ts`
- **Tests:** 55 PASS (0 fail, 0 skip)
- **Covers:** 11-item checklist template, `initChecklist`, `checklistProgress`, status transitions, `normalizeTrip` checklist round-trip, `tripPhase`, `buildPlanTimeline`
- **Key invariant:** Plan has ZERO overlaps after lock-in

### FP07 — Budget / Timezone / Ride (web)
- **Files:** `domain/pearlsUtils.test.ts`, `domain/timezoneUtils.test.ts`, `domain/travel.test.ts`, `data/editionTimezone.test.ts`, `data/rideState.test.ts`, `data/companionGaps.test.ts`, `components/transportConflict.test.ts`
- **Tests:** 144 PASS (0 fail, 0 skip)
- **Breakdown:**
  - Pearls arithmetic (REAL import): 19 (LEIA reference table 9×, edge cases 6, constants 3, presetTable 1)
  - Timezone math (REAL import): 15 (BRT/CEST 3, DST 4, device independence 2, overnight 3, nextDay 3)
  - Edition timezone: 24 (known 7, unknown 4, emptyTripData 6, normalizeTrip 6, default guard 1)
  - Ride state: 29 (defaults 3, round-trip 2, corrupted 6, partial 3, invalid 8, isolation 2, clear 2, migration 3)
  - Companion gaps (NEW): 17 (defaultPearlRate 7, walkMin=0 3, consumptionDays 7)
  - Transport conflict: 22 (calculateLastShowConflict, detectPlanTransportConflicts)
  - Travel matrix: 18 (buildTravelMatrix)
- **Key invariants:**
  - Pearl rate is ALWAYS null — never assumes official rate
  - `consumptionDays` validated against [1,3,4] only
  - BRT -180 year-round (no DST since 2019)
  - `walkMin="0"` accepted (same stage / shuttle scenario)
  - Default TZ parameter REMOVED from `timeToMs/formatTimeInTz` (P2-1 fix)

### FP08 — Offline / Privacy (web + E2E)
- **Files:** `offline/prepareOffline.test.ts` (unit), `e2e/sw-privacy.spec.ts`, `e2e/pwa-upgrade-local.spec.ts` (E2E)
- **Tests:** 16 unit + 14 E2E = 30 PASS
- **Covers:** Manifest lifecycle, edition-scoped, privacy constraints, failure/rollback, SW cache inspection, offline shell fallback, SW upgrade v1→v2
- **Key invariants:**
  - Guide/admin API responses NEVER enter SW Cache Storage
  - All caches follow version-keyed naming
  - Requests with admin token NEVER cached
  - v1→v2 upgrade preserves storage, no private cache

### FP09 — Guide Editorial (server + E2E)
- **Files:** `server/test/guide-cas.test.ts`, `guide-fragment-cas.test.ts`, `guide-only-edition.test.ts`, `guide-cache-invalidation.test.ts`, `guide-audit-cas.test.ts` (server), `e2e/admin-guide.spec.ts`, `e2e/qa-cas-http-local.spec.ts` (E2E)
- **Tests:** 68 server unit + 20 E2E = 88 PASS
- **Covers:** CAS atomic SQL, 409 conflict, monotonicity, side-effect-free rejection, guide-only editions, cache invalidation, admin auth guards, authenticated guide preview
- **Key invariant:** Atomic `WHERE revision=?` with `meta.changes` (not read-then-write)

### FP10 — Golden / Regression (server + E2E)
- **Files:** `server/test/guide-audit-cas.test.ts` (server), `e2e/prod-smoke-local.spec.ts` (E2E)
- **Tests:** 7 server + 13 E2E = 20 PASS
- **Covers:** Audit CAS integrity, production smoke (golden path), regression assertions

### Guard / Deploy Chain
- **Files:** `tests/guard-prod-bundle.test.ts`, `tests/deploy-chain.test.ts`
- **Tests:** 26 PASS (19 guard + 7 chain)
- **Covers:** localhost blocked, 127.0.0.1 blocked, missing API URL blocked, no dist blocked, incident 803e356 blocked, clean bundle passes, clean with vendor chunks passes
- **Safety property:** Guard rejection → wrangler NEVER invoked (marker file absent)
- **GUARD_DIST security:** Cleared in `deploy-web.mjs` — test-only override cannot bypass prod guard
- **CI:** `DRY_RUN=1 npm run deploy` runs build:deploy + guard, skips wrangler

---

## Production Verification

- **Deploy:** SHA `cd7524d` via `deploy-web.mjs` (3-layer guard)
- **URL:** `https://festpilot.pages.dev`
- **API:** `https://festpilot.trippilot.workers.dev`
- **Bundle:** 61 JS files, no private hosts, API URL verified (2× guard passes)
- **Articles:** 52 published, 6 drafts (not published)
- **QA spot-checks:** A visual 10/10, SW 52/52 offline scenarios, B admin 53/53

---

## Extraction Summary (this SHA)

| Module | Extracted from | Functions | Tests |
|--------|---------------|-----------|-------|
| `domain/pearlsUtils.ts` | `PearlsCalculator.tsx` | `presetTotal`, `presetTable`, `QUICK_PRESETS`, `DAY_OPTIONS` | 19 |
| `domain/timezoneUtils.ts` | `TransportConflict.tsx` | `getTzOffsetMinutes`, `nextDay`, `timeToMs`, `formatTimeInTz` | 15 |

**Zero behavioral change.** Components re-export/import from the new modules. All callers verified.
