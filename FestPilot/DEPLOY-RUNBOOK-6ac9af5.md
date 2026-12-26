# Deploy Runbook — SHA 6ac9af5

**Date prepared:** 2026-12-26  
**Target SHA:** `2d01a51` (includes ETag expiry fix + orphan presence cleanup)  
**Scope:** D1 migrations 0019+0020, auth cache, guide ETag/single-article, client cache:default  
**Risk:** LOW — migrations are additive (CREATE INDEX IF NOT EXISTS), code is backward-compatible  
**Prerequisites:** Editorial audit of `9aca31a` must complete with 0 blockers

---

## Pre-Deploy Checklist

- [ ] Editorial audit of `9aca31a` complete (ETag expiry-without-bump adversarial tested)
- [ ] QA-A auth cache security audit confirmed: ✅ SAFE (see `/tmp/festpilot-qa-a/d1-squad/AUTH-CACHE-SECURITY-AUDIT.md`)
- [ ] CI green on exact SHA: `1491 tests = 1049 web + 442 server, 0 failures`
- [ ] TSC pass (server + web)
- [ ] Web build success (`npm run build:deploy`)
- [ ] D1 daily quota check: verify rows_read reset (< 500K at start of deploy window)

---

## Step 0 — Verify SHA & CI

```bash
cd ~/projetos/festival-copilot
git rev-parse --short HEAD   # Must be 6ac9af5 (or approved successor)

# Verify local CI matches remote
cd FestPilot/server && npx vitest run --reporter=dot | tail -5
cd ../web && npx vitest run --reporter=dot | tail -5
```

**Gate:** 1049 web + 432 server = 1481 tests, 0 failures.

---

## Step 1 — D1 Backup (Time Travel)

Cloudflare D1 has automatic 30-day Time Travel backups. Record the timestamp before migration:

```bash
echo "Pre-migration timestamp: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
# Save this — it's the rollback point for Time Travel
```

**D1 Time Travel restore:** Dashboard → Workers & Pages → D1 → festpilot → Settings → Restore to point in time.

---

## Step 2 — Count Migrations (Pre-Flight)

```bash
cd ~/projetos/festival-copilot/FestPilot/server
ls migrations/ | wc -l    # Should be 20 (0001..0020)

# Check which are already applied remotely:
npx wrangler d1 migrations list festpilot --remote
# Expected: 0001-0018 applied, 0019+0020 pending
```

**Gate:** Exactly 2 pending migrations (0019 + 0020).

---

## Step 3 — Apply Migrations (D1 Remote)

```bash
cd ~/projetos/festival-copilot/FestPilot/server
npx wrangler d1 migrations apply festpilot --remote
```

**Expected output:**
```
Migrations to be applied:
  0019_group_member_user_index.sql
  0020_guide_indexes.sql
✅ 2 migration(s) applied
```

**Verify indexes created:**
```bash
npx wrangler d1 execute festpilot --remote --command \
  "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_g%' ORDER BY name"
```

Expected: `idx_group_member_user`, `idx_guide_category_edition`, `idx_guide_evidence_edition_id`, `idx_guide_fragment_edition_order` (plus existing indexes).

---

## Step 4 — Deploy Worker (Server)

```bash
cd ~/projetos/festival-copilot/FestPilot/server
npx wrangler deploy
```

**Gate:** Deploy succeeds, no errors.

---

## Step 5 — Deploy Web (Pages)

```bash
cd ~/projetos/festival-copilot/FestPilot/web
node scripts/deploy-web.mjs
```

**Gate:** "✅ FestPilot web deployed successfully."

---

## Step 6 — Smoke Test (Minimal, 5 assertions)

```bash
# 1. Lineup still loads (not broken by code changes)
curl -s https://festpilot.trippilot.workers.dev/api/lineup/festival | jq '.festival.name'
# Expected: "Tomorrowland Belgium 2026" or similar

# 2. Guide catalog still returns (ETag works)
curl -sI https://festpilot.trippilot.workers.dev/api/guides/tomorrowland-belgium-2026 | grep -E "ETag|HTTP"
# Expected: HTTP/2 200, ETag: "guide-tomorrowland-belgium-2026-rN"

# 3. Guide ETag conditional works (304)
ETAG=$(curl -sI https://festpilot.trippilot.workers.dev/api/guides/tomorrowland-belgium-2026 | grep ETag | awk '{print $2}' | tr -d '\r')
curl -sI -H "If-None-Match: $ETAG" https://festpilot.trippilot.workers.dev/api/guides/tomorrowland-belgium-2026 | grep HTTP
# Expected: HTTP/2 304

# 4. Single-article endpoint works
curl -s https://festpilot.trippilot.workers.dev/api/guides/tomorrowland-belgium-2026/articles/what-to-bring | jq '.article.slug'
# Expected: "what-to-bring" (or any known slug)

# 5. D1 quota check (wait ~5 min for dashboard update)
# Dashboard → Workers & Pages → D1 → festpilot → Analytics
# Verify rows_read is not spiking abnormally
```

---

## Step 7 — Post-Deploy Monitoring (24h)

After 24 hours, compare D1 analytics:

| Metric | Before | After | Expected |
|--------|--------|-------|----------|
| Total rows_read/day | ~4.7M | < 3.6M | -23% minimum |
| guide_fragment rows/call | ~235 | < 170 | SEARCH not SCAN |
| guide_category rows/call | ~26 | < 13 | SEARCH not SCAN |
| Squad calls rows_read | ~1.67M | < 500K | Indexed joins |
| Auth UPDATE writes/call | ~1.0 | ~0.1 | Throttled |

---

## Rollback Plan

### If migrations cause issues:

Migrations are additive (CREATE INDEX IF NOT EXISTS). They cannot break queries.
To remove indexes (unnecessary but safe):

```bash
npx wrangler d1 execute festpilot --remote --command \
  "DROP INDEX IF EXISTS idx_group_member_user"
npx wrangler d1 execute festpilot --remote --command \
  "DROP INDEX IF EXISTS idx_guide_fragment_edition_order"
npx wrangler d1 execute festpilot --remote --command \
  "DROP INDEX IF EXISTS idx_guide_category_edition"
npx wrangler d1 execute festpilot --remote --command \
  "DROP INDEX IF EXISTS idx_guide_evidence_edition_id"
```

### If code changes cause issues:

Deploy the previous SHA (last known-good):

```bash
# Revert to pre-optimization deploy
cd ~/projetos/festival-copilot
git checkout 553657c  # P0-02 fix SHA
cd FestPilot/server && npx wrangler deploy
cd ../web && node scripts/deploy-web.mjs
```

### If D1 quota spikes:

Time Travel restore to pre-migration timestamp (Step 1). Then revert code as above.

---

## What Changed (Summary)

| Component | Change | Backward Compatible |
|-----------|--------|:-------------------:|
| Migration 0019 | `idx_group_member_user(user_id, group_id)` | ✅ |
| Migration 0020 | 3 guide indexes (fragment, category, evidence) | ✅ |
| `groups.ts` | `listMyGroups` JOIN rewrite (1 bind, gm.role direct) | ✅ |
| `users.ts` | Auth cache + last_seen throttle | ✅ |
| `guideRepo.ts` | `buildPublicCatalog` edition pass-through + `getPublicArticleDetail` | ✅ |
| `guide-routes.ts` | ETag on all endpoints, single-article dedicated | ✅ |
| `admin.ts` | ETag/304 on admin guide endpoint | ✅ |
| `useGuide.ts` | `cache: "default"` for public (was "no-store") | ✅ |

All changes are backward-compatible. No schema changes, no data mutations, no breaking API changes.
