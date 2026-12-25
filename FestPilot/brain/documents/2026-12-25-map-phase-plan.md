# Map Phase — Milestones & Acceptance Criteria

> **SHA baseline:** `2cc5907` (guide phase closed)
> **Date:** 2026-12-25
> **Source:** UC-09 to UC-15 from `implementation-phases.md` + DEC-030/031/033/040/050
> **QA agents:** A (public UX), B (admin contract), SW (consent/privacy/offline), editorial (assets/data)

---

## Invariants (MUST hold across ALL milestones)

1. **DEC-030** — Overlay ALWAYS vector SVG, NEVER baked into the raster base
2. **DEC-050** — Stages/labels/pins = interactive vector overlay on top
3. **DEC-040** — Base = pre-rendered raster WebP (not inline 20MB SVG)
4. **DEC-015** — Presence coarse by default (stage-snap), precise = explicit opt-in
5. **DEC-031** — Never trace Google imagery
6. No edition cross-contamination: BR2027 user NEVER silently receives Belgium map
7. Absent map = honest fallback, not broken screen
8. No real GPS in tests
9. 52 published articles / 6 editorial holds preserved

---

## P0 — Hardcoded Edition Resolution (PRIORITY)

### Current state (8 files hardcode `"tomorrowland-deschorre"`)
- `MapScreen.tsx:8`, `MapView.tsx:93`, `MeetSpotScreen.tsx:20`, `SafetyScreen.tsx:26`
- `MeetConvergenceMap.tsx:53`, `CoarsePresenceMap.tsx:85`, `offline.ts:10-11`

### Resolution chain (target)
```
useActiveEdition() → editionKey → festivalId (ULID)
                   → GET /api/festivals/<ULID>/map
                   → FestivalMapDto { assetSlug, transform, baseUrls }
                   → mapBaseUrl(assetSlug, palette)
                   → /maps/<assetSlug>[-day].webp
```

### Honest fallback for absent map
- API returns 404 → `MapView` shows "Map not available for this edition"
- No default to Belgium, no silent substitute
- Meet/safety screens: disable map features, show text-only presence

---

## Milestone 1 — Dynamic MapScreen + honest fallback
**Files:** `MapScreen.tsx`, `MapView.tsx`
**AC:**
- [ ] `MapScreen` reads `activeEditionKey` from companion store, extracts festival ID
- [ ] `MapView` accepts `festivalId` (ULID), fetches `/api/festivals/<id>/map`
- [ ] If map API returns 404 → renders "Map not available" with edition name
- [ ] If map API returns OK → uses `assetSlug` for base URL + transform from DTO
- [ ] Zero hardcoded slugs in `MapScreen` or `MapView`
- [ ] Tests: `mapResolution.test.ts` expanded for resolution chain

**WAIT for QA-B** before modifying admin or server contract.

## Milestone 2 — Meet/safety/presence screens
**Files:** `MeetSpotScreen.tsx`, `SafetyScreen.tsx`, `MeetConvergenceMap.tsx`, `CoarsePresenceMap.tsx`
**AC:**
- [ ] All 4 screens receive festivalId from context (not hardcoded)
- [ ] Absent map → meet/safety degrade gracefully (text-only presence, no broken map)
- [ ] Presence remains coarse-only until explicit consent (DEC-015)

**WAIT for QA-SW** consent/privacy report.

## Milestone 3 — Offline per-edition
**Files:** `data/offline.ts`, SW cache logic
**AC:**
- [ ] Offline caches map assets per active edition's `assetSlug`
- [ ] Edition switch invalidates old edition's map cache
- [ ] No cross-edition cache leak (BR user doesn't get cached BE assets)

**WAIT for QA-SW** offline audit report.

## Milestone 4 — Brasil 2027 map (when venue is known)
**AC:**
- [ ] Venue determined (Itu / Interlagos / other)
- [ ] Map generated via `spikes/map-art/` pipeline
- [ ] Assets uploaded via admin, stored in D1 + static
- [ ] BR2027 map renders correctly in app

**BLOCKED:** venue not yet determined. Do NOT invent fictitious map.

---

## UC Coverage Matrix

| UC | Title | Milestone | Current Status |
|---|---|---|---|
| UC-09 | Admin import KML + auto-match | M4 | ✅ Belgium (admin editor exists) |
| UC-10 | Admin stages + travel matrix | — | ✅ Belgium (API exists) |
| UC-11 | GPS → stage resolution | M1 | ✅ Belgium (affine works) |
| UC-12 | Now & Next walk-time | — | ✅ Functional |
| UC-13 | Offline-first map | M3 | ⚠️ Hardcoded BE |
| UC-14 | Walk-time reminder | — | ✅ Functional |
| UC-15 | POI map layer | — | ✅ Belgium (overlay works) |

---

## Existing tests (40 unit, all pass)

| File | Tests | Coverage |
|---|---|---|
| `transform.test.ts` | 6 | Affine math, geoToSvg |
| `MapView.test.tsx` | 4 | DEC-050 overlay |
| `panClamp.test.ts` | 12 | Zoom limits |
| `presencePins.test.ts` | 14 | Coarse presence |
| `mapBase.test.ts` | 4 | URL resolution |
| `mapResolution.test.ts` | 8 | **NEW** — per-edition resolution |
| **Total** | **48** | |

---

## QA Agent Coverage (parallel, independent)

| Agent | Focus | Status |
|---|---|---|
| QA-A | Public UX: BR/BE map rendering, hardcoded festivalId, spot checks | 🔄 Testing |
| QA-B | Admin contract: save/load/preview/publish, GCP, stages, POIs | 🔄 Auditing |
| QA-SW | Consent, auth, stale/TTL, isolation, offline | 🔄 Auditing |
| Editorial | Sources/assets per edition, drafts untouched | 🔄 Auditing |
