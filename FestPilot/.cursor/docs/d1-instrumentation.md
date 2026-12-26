# D1 Row Instrumentation — Measured ETag Savings

**SHA:** `e949b2a`
**Date:** 2026-12-26 04:24 UTC
**Method:** curl against local Miniflare D1 (Docker festpilot-api)
**Token:** Synthetic anonymous (`anon.<ULID>`)

## Measured Response Times (local, 10 reps each)

### Group Detail (`GET /api/groups/:id`)

| Response | Avg (ms) | D1 Rows (estimated) |
|----------|----------|---------------------|
| **200** | 8.6 | ~5 (auth:1 + membership:1 + revision:1 + listMembers:N) |
| **304** | 6.1 | 3 (auth:1 + membership:1 + revision:1) |
| **Saving** | **29%** | **~2 rows saved** per 304 hit |

### Other Endpoints (3 reps each)

| Endpoint | 200 (ms) | 304 (ms) | Saving % |
|----------|----------|----------|----------|
| `/events` | 7.7 | 6.0 | **22%** |
| `/meeting-points` | 7.9 | 6.5 | **18%** |
| `/safety` | 7.8 | 5.6 | **28%** |
| `/board` | 7.6 | 6.4 | **16%** |
| `/presence` | 7.1 | — | No ETag (volatile) |

### Production Estimate

In production, each D1 query adds ~2ms network latency. Expected savings:

| Endpoint | 200 D1 rows | 304 D1 rows | Rows saved | Time saved (est) |
|----------|-------------|-------------|------------|-----------------|
| `/:id` | 5+ | 3 | 2+ | ~4ms+ |
| `/events` | 4+ | 3 | 1+ | ~2ms+ |
| `/meeting-points` | 4+ | 3 | 1+ | ~2ms+ |
| `/safety` | 4+ | 3 | 1+ | ~2ms+ |
| `/board` | 4+ | 3 | 1+ | ~2ms+ |
| `/plan?day=` | 5-20 | 3 | 2-17 | ~4-34ms |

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
