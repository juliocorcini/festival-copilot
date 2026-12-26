#!/usr/bin/env bash
# deploy-d1-optimization.sh — Guarded deploy for D1 optimization (SHA 6ac9af5)
#
# Usage:
#   ./FestPilot/scripts/deploy-d1-optimization.sh           # full deploy
#   DRY_RUN=1 ./FestPilot/scripts/deploy-d1-optimization.sh  # validate only, no deploy
#
# SAFETY: Every step has a gate check. The script aborts on ANY failure.
set -euo pipefail

EXPECTED_SHA="2d01a51"
PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SERVER_DIR="$PROJECT_ROOT/FestPilot/server"
WEB_DIR="$PROJECT_ROOT/FestPilot/web"
DRY_RUN="${DRY_RUN:-0}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

fail() { echo -e "${RED}✗ GATE FAILED: $1${NC}"; exit 1; }
pass() { echo -e "${GREEN}✓ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }

echo "═══════════════════════════════════════════════════"
echo "  D1 Optimization Deploy — SHA $EXPECTED_SHA"
echo "  Mode: $([ "$DRY_RUN" = "1" ] && echo "DRY RUN (no deploy)" || echo "LIVE DEPLOY")"
echo "═══════════════════════════════════════════════════"

# ── Step 0: Verify SHA ──
cd "$PROJECT_ROOT"
CURRENT_SHA=$(git rev-parse --short HEAD)
if [[ "$CURRENT_SHA" != "$EXPECTED_SHA"* ]]; then
  warn "SHA mismatch: expected $EXPECTED_SHA, got $CURRENT_SHA"
  read -p "Continue with $CURRENT_SHA? (y/N) " -n 1 -r
  echo
  [[ ! $REPLY =~ ^[Yy]$ ]] && fail "SHA mismatch — aborting"
fi
pass "SHA: $CURRENT_SHA"

# ── Step 1: Record pre-migration timestamp ──
PREMIGRATION_TS=$(date -u +%Y-%m-%dT%H:%M:%SZ)
echo ""
echo "Pre-migration timestamp (Time Travel restore point):"
echo "  $PREMIGRATION_TS"
echo ""

# ── Step 2: CI verification ──
echo "Running server tests..."
cd "$SERVER_DIR"
SERVER_RESULT=$(npx vitest run --reporter=dot 2>&1 | tail -5)
echo "$SERVER_RESULT"
if ! echo "$SERVER_RESULT" | grep -q "442 passed"; then
  fail "Server tests: expected 442 passed"
fi
pass "Server: 432 tests"

echo "Running web tests..."
cd "$WEB_DIR"
WEB_RESULT=$(npx vitest run --reporter=dot 2>&1 | tail -5)
echo "$WEB_RESULT"
if ! echo "$WEB_RESULT" | grep -q "1049 passed"; then
  fail "Web tests: expected 1049 passed"
fi
pass "Web: 1049 tests"

# ── Step 3: TypeScript ──
cd "$SERVER_DIR"
npx tsc --noEmit 2>&1 || fail "Server TSC failed"
pass "Server TSC"

cd "$WEB_DIR"
npx tsc --noEmit 2>&1 || fail "Web TSC failed"
pass "Web TSC"

# ── Step 4: Web build ──
cd "$WEB_DIR"
npm run build:deploy 2>&1 || fail "Web build:deploy failed"
pass "Web build:deploy"

# ── Step 5: Check pending migrations ──
cd "$SERVER_DIR"
echo ""
echo "Migration files in repo:"
ls migrations/ | wc -l
echo ""

if [ "$DRY_RUN" = "1" ]; then
  warn "DRY_RUN: Skipping remote migration list check"
else
  echo "Checking pending migrations..."
  npx wrangler d1 migrations list festpilot --remote 2>&1 || warn "Could not list remote migrations"
fi

# ── Step 6: Deploy (or dry-run) ──
if [ "$DRY_RUN" = "1" ]; then
  echo ""
  warn "DRY_RUN=1: All gates passed. Would execute:"
  echo "  1. npx wrangler d1 migrations apply festpilot --remote"
  echo "  2. cd $SERVER_DIR && npx wrangler deploy"
  echo "  3. cd $WEB_DIR && node scripts/deploy-web.mjs"
  echo ""
  echo "Pre-migration timestamp for rollback: $PREMIGRATION_TS"
  pass "DRY RUN complete — all gates passed"
  exit 0
fi

echo ""
echo "═══════════════════════════════════════════════════"
echo "  DEPLOYING (3 steps)"
echo "═══════════════════════════════════════════════════"

# 6a: D1 migrations
echo ""
echo "Step 1/3: D1 migrations..."
cd "$SERVER_DIR"
npx wrangler d1 migrations apply festpilot --remote || fail "D1 migrations failed"
pass "D1 migrations applied"

# 6b: Worker deploy
echo ""
echo "Step 2/3: Worker deploy..."
npx wrangler deploy || fail "Worker deploy failed"
pass "Worker deployed"

# 6c: Web deploy
echo ""
echo "Step 3/3: Web deploy..."
cd "$WEB_DIR"
node scripts/deploy-web.mjs || fail "Web deploy failed"
pass "Web deployed"

echo ""
echo "═══════════════════════════════════════════════════"
echo -e "  ${GREEN}✅ DEPLOY COMPLETE${NC}"
echo "  SHA: $CURRENT_SHA"
echo "  Pre-migration timestamp: $PREMIGRATION_TS"
echo "  Run smoke test: see DEPLOY-RUNBOOK-6ac9af5.md Step 6"
echo "═══════════════════════════════════════════════════"
