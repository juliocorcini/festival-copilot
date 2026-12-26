# FestPilot Release Runbook

**Last updated:** 2026-12-26 (session 25 commits: `3d65680` → `b5b1e62`)

## Pre-flight Checklist

| Check | Command | Expected |
|-------|---------|----------|
| CI green on HEAD | Verify GitHub Actions on `b5b1e62` | ✅ All jobs pass |
| Workspace typecheck | `cd FestPilot && npm run typecheck` | 0 errors |
| Unit tests | `cd FestPilot/web && npx vitest run` | 1679 pass, 0 fail |
| Server tests | `cd FestPilot/server && npx vitest run` | 549 pass, 0 fail |
| Server build | `cd FestPilot/server && npm run build` | Dry-run exits cleanly |
| Web build | `cd FestPilot/web && npm run build` | No >500KB warning |
| E2E (optional) | `FP_ISOLATED=yes npx playwright test` | 49 pass |

## Deployment Order

**Critical: deploy in this EXACT order. Never deploy web before server.**

### Step 1: D1 Migrations (if any new)

```bash
cd FestPilot/server
npx wrangler d1 migrations list DB --remote
# Check if 0021_guide_templates.sql is listed as applied.
# If not:
npx wrangler d1 migrations apply DB --remote
```

### Step 2: Server (Workers)

```bash
cd FestPilot/server
npx wrangler deploy
```

**Smoke after server deploy:**
```bash
curl -s https://festpilot.trippilot.workers.dev/ | jq .
# Expected: { "name": "FestPilot API", "ok": true }

curl -s https://festpilot.trippilot.workers.dev/api/health | jq .
# Expected: { "ok": true, "service": "festpilot-api" }

curl -s https://festpilot.trippilot.workers.dev/api/guides/tomorrowland-brasil-2027 | jq '.articles | length'
# Expected: 52 (all production articles approved; 6 draft-only articles excluded from public API)
```

### Step 3: Web (Cloudflare Pages)

```bash
cd FestPilot/web
npm run build:deploy
npm run deploy
```

**Smoke after web deploy:**
- Load the production URL in a browser
- Check DevTools → Network → no 404s on JS/CSS chunks
- Check DevTools → Application → Service Worker registered
- Navigate to Guide → verify articles load
- Open Settings → Offline → verify prepare button works
- Verify SW version matches the deployed build

### Step 4: Post-deploy Verification

```bash
# 1. Check D1 reads are within budget (should be below 60% with mitigations)
# Monitor via Cloudflare Dashboard → Workers → D1 → Analytics

# 2. Verify error rate
# Check Cloudflare Dashboard → Workers → Real-time logs
# No "internal error" responses within first 5 minutes

# 3. Check guide draft safety
for s in budget gru-shuttle lineup lockers metro-night tent-rental; do
  curl -s "https://festpilot.trippilot.workers.dev/api/guides/tomorrowland-brasil-2027" | \
    jq --arg s "$s" 'if [.articles[].slug] | any(. == $s) then "FAIL: draft \($s) leaked!" else "OK: \($s) not in public API" end'
done
```

## Rollback Procedure

### Quick Rollback (< 5 minutes)

```bash
# 1. Server: revert to previous version
cd FestPilot/server
npx wrangler rollback
# Or deploy a specific known-good commit:
git checkout <good-sha> -- .
npx wrangler deploy

# 2. Web: Cloudflare Pages auto-keeps previous deployments
# Go to Cloudflare Dashboard → Pages → festpilot → Deployments
# Click "Rollback" on the previous deployment
```

### D1 Migration Rollback

**D1 migrations are NOT reversible.** If a migration causes issues:
1. Write a NEW migration that reverses the changes
2. Apply it: `npx wrangler d1 migrations apply DB --remote`
3. Never manually edit the production database

### Full Rollback (server + web)

```bash
# Find the last known-good commit
git --no-pager log --oneline -10

# Checkout and deploy
git checkout <good-sha>
cd FestPilot/server && npx wrangler deploy
cd FestPilot/web && npm run build:deploy && npm run deploy
```

## Backup

### D1 Database

```bash
# Export D1 to local file (requires Cloudflare API token)
npx wrangler d1 export DB --remote --output=backup-$(date +%Y%m%d-%H%M%S).sql
```

### R2 Storage

R2 objects are immutable (versioned keys). No backup needed — objects are never overwritten.

## Safety Constraints

- **NEVER deploy without CI green on the exact SHA**
- **NEVER skip D1 migrations before server deploy**
- **NEVER deploy web before server** (the new web may call APIs the old server doesn't have)
- **NEVER run mass D1 operations in production** (53% daily quota)
- **Monitor D1 reads after deploy** — mitigations should bring usage below 35%
- **Keep 52+6 articles** — 52 approved, 6 original drafts, 6 categories
- **Draft slugs NEVER approved**: budget, gru-shuttle, lineup, lockers, metro-night, tent-rental
- **Error responses**: generic `{ error: "internal error" }`, never SQL schema

## Key Commits in This Release

| SHA | Description | Risk |
|-----|-------------|------|
| `6b8a21d` | P1 offline fix + D1 mitigation | Medium — changes polling behavior |
| `8c3ace9` | Bundle split (579→391KB) | Low — only build output |
| `4606f68` | Global error handler | Low — safety net, no behavior change |
| `b5b1e62` | Canonical seed (46+6 drafts) | Low — E2E only |

## D1 Quota Monitoring

| Metric | Before Deploy | Expected After |
|--------|--------------|----------------|
| D1 reads/day | 2.67M (53.4%) | 1.0-1.5M (20-30%) |
| D1 writes/day | ~819 | No change |
| Tick queries/min/user | 12 | 8 |
| WS burst reads | 5-6 per event | 5-6 per event (but debounced 1s) |
| Focus burst reads | 5-6 per switch | 0-1 per switch (stale guard) |
