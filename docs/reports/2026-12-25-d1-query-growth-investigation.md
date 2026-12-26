# D1 Query Growth Investigation — 380k → 1.35M → 1.38M

**Date:** 2026-12-25
**Status:** Investigation (read-only, no prod changes)
**Observation window:** Dec 26 (UTC), 21h40–22h25 (45min)

## Observed Growth

| Time   | Reads  | Δ Reads   | Writes | Δ Writes |
|--------|--------|-----------|--------|----------|
| 21:40  | 380k   | —         | —      | —        |
| 22:11  | 1.35M  | +970k (31min) | 819  | —        |
| 22:25  | 1.38M  | +30k (14min)  | 819  | 0        |

**Growth rate:** ~31k reads/min (21:40–22:11), then ~2.1k reads/min (22:11–22:25).
**Write rate:** 819 total writes across the entire window → negligible.

## Client-Side Polling Sources (D1 Reads)

Each polling hook produces 1 API call per tick → 1+ D1 queries per call.

| Hook               | Interval | D1 queries/call | Consumers                |
|--------------------|----------|------------------|--------------------------|
| `usePresenceRoster` | 15s      | 1 (roster SELECT) | Presence screen          |
| `useMeetingPoints` | 30s       | 1 (points SELECT) | Squad home               |
| `useSafety`        | 15s       | 1 (safety SELECT) | Squad home, GlobalPingBanner |
| `useGroupEvents`   | 30s       | 1 (events SELECT) | Squad home               |
| `useBoard`         | via WS + focus | 1 (board SELECT) | Board screen          |
| `useSquadPlan`     | via WS + focus | 1 (plan SELECT)  | Squad plan screen     |
| `GlobalPingBanner` | via safety (above) | 0 (piggybacks) | App-wide banner      |

### Additional triggers (non-interval):

- **`useGroupLive` (WebSocket):** Every `"changed"` message triggers immediate refetch of ALL consumers in that group → burst of 4-6 D1 queries per group per message.
- **`visibilitychange` / `focus`:** Tab focus triggers immediate refetch of all visible hooks.
- **Cron lineup ingest:** Every 6h (`0 */6 * * *`) — reads festival data, writes revisions. Only 819 writes in window → not the main cause.
- **`readBoundedBody` refactoring:** No change to query count; just streaming behavior.

## Per-User D1 Query Rate (in group, app open)

Assuming a single user with 1 group and app focused:

| Source          | Interval | D1 reads/min |
|-----------------|----------|-------------|
| Presence roster | 15s      | 4           |
| Safety          | 15s      | 4           |
| Meeting points  | 30s      | 2           |
| Group events    | 30s      | 2           |
| **Total**       |          | **12/min**  |

**Plus:** Every WebSocket `"changed"` → +6 reads burst × (times per minute).

If a 5-user group has 1 presence keepalive per 30s → ~10 "changed"/min → 60 extra reads/min/user.

## Hypothesis: Burst at 21:40–22:11

~31k reads/min for 31min = 970k reads.
- If 50 users online in groups → 50 × (12 + 60) = 3,600 reads/min from polling alone.
- 31k reads/min needs ~430 "user-equivalents" of polling — this suggests:
  1. **Multiple tabs/windows** per user (each runs independent intervals).
  2. **WebSocket reconnect storms** (each reconnect triggers full refetch of all hooks).
  3. **Service Worker background fetch** adding to the count.

The dropoff to 2.1k reads/min at 22:11+ suggests users closed tabs or the reconnect storm settled.

## Root Cause Assessment

| Factor | Impact | Confidence |
|--------|--------|------------|
| Client-side setInterval polling (4 hooks × 15-30s) | **HIGH** | VERIFIED — code confirmed |
| WebSocket "changed" fanout triggers 4-6 reads per message | **HIGH** | VERIFIED — code confirmed |
| Multiple tabs multiply all intervals | **MEDIUM** | HIGH CONFIDENCE — no tab dedup in code |
| Service Worker background fetching | **LOW** | LOW CONFIDENCE — needs SW code review |
| Cron ingest | **NEGLIGIBLE** | VERIFIED — only 819 writes |

## Fix Recommendations (Two Levels)

### Level 1: Quick Wins (no behavioral change)

1. **BroadcastChannel tab dedup:** Only the leader tab polls; others listen via BroadcastChannel.
   - Expected reduction: 2-5x for multi-tab users.
   
2. **Visibility-aware polling:** `setInterval` only when `document.visibilityState === "visible"`.
   - Currently some hooks do this for focus-refetch but the intervals run regardless.
   - Expected reduction: ~30% (background tabs).

3. **Increase safety/presence tick to 30s** (from 15s).
   - 2 of 4 hooks cut in half → 25% reduction.

### Level 2: Architectural (larger change)

4. **Server-Sent Events (SSE) instead of poll+WS hybrid:** Push roster/points/events diffs instead of full refetch per "changed".
   - Eliminates 90%+ of periodic reads.
   
5. **ETag/304 on group endpoints:** Server returns 304 if data unchanged → D1 read but no transfer. Requires caching layer.

6. **Coalesce group reads:** One "group state" endpoint returning roster+points+events+plan in 1 D1 query instead of 4 separate queries.

## V2 Live Status

SW confirmed V2 is NOT published. The 380k→1.35M growth is from V1 (currently live).
No deploy action needed — this is existing behavior.

---

## Mitigation Status (Updated 2026-12-26)

**D1 at time of investigation:** 380k→1.35M→1.38M (original report)
**D1 at latest user report:** 2.67M/5M (53.4%) + 540k/30min

### Level 1 Fixes — ALL APPLIED ✅

| Fix | Commit | Expected Impact |
|-----|--------|-----------------|
| BroadcastChannel tab dedup (`useTabLeader`) | `43c0476` | /N for multi-tab users |
| Visibility-aware polling (`useVisibilityInterval`) | `670b5d8` | ~30% (background tabs) |
| **Shared WS pool** (one WS per group per tab, 1s debounce) | `6b8a21d` | 80-85% reduction in WS-triggered bursts |
| **Stale-guarded focus refetch** (`useFocusRefetch`) | `6b8a21d` | ~80% reduction in focus bursts |
| **Interval bumps** (presence 15→30s, events 30→60s, points 30→60s) | `6b8a21d` | 33% reduction in tick queries |

### Polling Rate After Fixes

| Source | Before | After | Reduction |
|--------|--------|-------|-----------|
| Presence roster | 4/min (15s) | 2/min (30s) | −50% |
| Safety | 4/min (15s) | 4/min (15s) | 0% (urgent) |
| Meeting points | 2/min (30s) | 1/min (60s) | −50% |
| Group events | 2/min (30s) | 1/min (60s) | −50% |
| **Total tick** | **12/min** | **8/min** | **−33%** |
| WS burst (per "changed") | 5-6 reads (5 WS) | 5-6 reads (1 WS, debounced) | −80% bursts |
| Focus burst | 5-6 reads (all hooks) | 0-1 reads (stale guard) | −80-100% |

### Additional D1 mitigations in this deploy

- `d1_rows_read` added to runway model (5M daily ceiling)
- Bundle lazy split reduced initial load (fewer first-paint fetches)
- E2E tests do NOT hit prod D1 (synthetic data, FP_ISOLATED=yes)

### Remaining Level 2 (Architectural — not yet implemented)

4. SSE instead of poll+WS hybrid → push diffs, eliminate 90%+ of periodic reads
5. ETag/304 on group endpoints → D1 read but no transfer on unchanged data
6. Coalesce group reads → 1 D1 query instead of 4 per tick

### Expected Combined Reduction

Level 1 fixes combined should deliver **50-70% reduction** in D1 reads per user.
At 53.4% daily usage, this would bring typical usage down to **25-35%** of the daily limit.

**Verification:** Requires a deploy + monitoring. The fixes are in `6b8a21d` → `86964d0` (master, not yet deployed).
