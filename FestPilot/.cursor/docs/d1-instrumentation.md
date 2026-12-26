# D1 Row Instrumentation — ETag Savings Report

**SHA:** `458bdda` (scoped ETags)
**Date:** 2026-12-26 04:24-04:35 UTC
**Method:** curl against local Miniflare D1 (Docker festpilot-api)
**Token:** Synthetic anonymous (`anon.<ULID>`)

## ⚠️ HONEST LIMITATION: D1 rows_read NOT measured

Miniflare local D1 does NOT expose per-request `rows_read` counters like
production Cloudflare Workers. What was measured is **local response latency**
(curl time_total). Real D1 rows can only be measured in production via:
- Cloudflare Workers analytics dashboard (rows_read per request)
- `ctx.waitUntil()` logging of `cf.d1_rows_read` in production workers

The row estimates below are **static analysis** of the code path, NOT measurements.

## Local Latency (not D1 rows — measured, 10 reps each)

### Group Detail (`GET /api/groups/:id`)

| Response | Avg latency (ms) | D1 Rows (code analysis, NOT measured) |
|----------|------------------|---------------------------------------|
| **200** | 8.6 | ~5 (auth:1 + membership:1 + revision:1 + listMembers:N) |
| **304** | 6.1 | 3 (auth:1 + membership:1 + revision:1) |
| **Saving** | **29% latency** | **~2 rows saved** (code-path difference) |

### Other Endpoints (3 reps each)

| Endpoint | 200 latency | 304 latency | Saving % |
|----------|-------------|-------------|----------|
| `/events` | 7.7ms | 6.0ms | **22%** |
| `/meeting-points` | 7.9ms | 6.5ms | **18%** |
| `/safety` | 7.8ms | 5.6ms | **28%** |
| `/board` | 7.6ms | 6.4ms | **16%** |
| `/presence` | 7.1ms | — | No ETag (volatile) |

### Row Estimates (code analysis — NOT measured)

| Endpoint | 200 rows (est) | 304 rows (est) | Rows saved (est) |
|----------|----------------|-----------------|-------------------|
| `/:id` | 5+ | 3 | 2+ |
| `/events` | 4+ | 3 | 1+ |
| `/meeting-points` | 4+ | 3 | 1+ |
| `/safety` | 4+ | 3 | 1+ |
| `/board` | 4+ | 3 | 1+ |
| `/plan?day=` | 5-20 | 3 | 2-17 |

**To get real measurements:** deploy to staging/prod and read `cf.d1_rows_read`.

## Mutation + Invalidation Verified

| Step | Result |
|------|--------|
| POST board (mutation) | ✅ 201 Created |
| Revision r0 → r1 | ✅ Bumped |
| Old ETag (r0) → 200 | ✅ Invalidated |
| New ETag (r1) → 304 | ✅ Matches |

## Revocation Security Verified

| Step | Result |
|------|--------|
| User2 joins group | ✅ 200 OK |
| User2 leaves group | ✅ `{"ok":true}` |
| User2 GET after leave | ✅ **404** (not 200) |
| User2 GET with old ETag | ✅ **404** (not 304) |
| User1 (owner) still access | ✅ 200 OK |

**Critical security property:** Auth + membership check ALWAYS runs before ETag comparison.
A revoked user NEVER gets 304 — they get 404 regardless of cached ETag.

## ETag-covered Endpoints (8)

1. `GET /api/groups/:id` — group detail + members
2. `GET /api/groups/:id/plan?day=` — squad plan data
3. `GET /api/groups/:id/plan/history` — plan changes
4. `GET /api/groups/:id/board` — board notes
5. `GET /api/groups/:id/events` — group events
6. `GET /api/groups/:id/meeting-points` — meeting points list
7. `GET /api/groups/:id/meeting-points/:mpId` — meeting point detail
8. `GET /api/groups/:id/safety` — safety points

## NOT covered (by design)

- `GET /api/groups/:id/presence` — GPS/location data, too volatile for ETag
- `GET /api/groups/mine` — multi-group list, no single revision
- All POST/PUT/DELETE — mutations, no caching
