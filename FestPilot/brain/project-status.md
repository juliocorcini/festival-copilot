# FestPilot — Project Status

> Last updated: 2026-12-25 (**52 articles published, 6 drafts, 50/52 visual components (12 migrated to offline SVG), SHA `cd7524d`**. Production PWA: `festpilot.pages.dev`. API: `festpilot.trippilot.workers.dev`. Tests: **955 web unit + 363 server unit + 222 E2E = 1540 total, 0 failures, 0 effective skips**. Deploy guard: 3-layer protection with 26 regression tests + CI DRY_RUN. QA-B final: pearlsUtils + timezoneUtils extracted, 51 real-import tests integrated.)

## Guide Visual Transformation (2026-12-25) — ✅ NEAR-COMPLETE (50/52)

Reference: 70-page PDF at `/mnt/c/Users/julio/FestPilot-guide-reference/Tomorrowland_Brasil_2027_EN_reference.pdf`

**Goal**: Transform text-heavy guide articles into visually rich, interactive experiences inspired by the PDF. Not a static copy — interactive and adapted to mobile PWA. Use SVG/HTML/CSS native components, not PDF images.

**Status (50/52 visual components live, SHA `3f110b7`)**:
- Wave 1 (11): TemperatureTable, BrazilSchematicMap, MetroDiagram×2, PhraseCards, PackingChecklist, PlugDiagram, OfflineChecklist, WeatherOverview, PaymentMethods, TicketCompare
- Wave 2 (15): StepGuide×2, SafetyTips, ComfortCompare, EntryTimes, VisaCheck, PassCompare, EsimSetup, AtmGuide, TransportCompare, AreaCompare, TentCompare, CampingTips, NeighborhoodCards, GatheringHighlight
- Wave 3 — QA-SW (13 articles): BeachCompare, RioCompare, FloripaPlanner, NortheastDestinations, ClubCards, LarocHighlight, MeetupCards, BarTabGuide, DayItinerary×2, RestaurantCards, FoodCards, ShoppingCards
- Wave 4 — QA-A (11 articles): AirportCompare, CghRailDiagram, ShuttleCompare, StayCompare, DistanceCompare, ArrivalTimeline, GateChecklist, MealOptions, PearlsSteps, MeetupPlan, EmergencyCards
- **Remaining 2 without visuals**: camp-morning, rest (text-only — no structured data to visualize per QA-A Tier 3 assessment)

**All**: .glass cards, Material Symbols, var(--ink/accent/muted), data-testid, PT/EN bilingual, no external images, offline-ready, ≥44px touch targets.

**Constraints**: Don't alter approved editorial content. No invented data/prices. Schematic maps must clearly state they're not geographically exact. All responsive (320/390/430px), PT/EN, accessible (≥44px controls), offline-ready.

## Editorial Publication (2026-12-25) — ✅ COMPLETE

**All editorial waves published** (Julio's explicit authorization):
- **52 articles approved & public** (including help), **6 drafts remaining** (budget/gru-shuttle awaiting Julio; lockers/tent-rental/lineup/metro-night blocked)
- **13 categories**, PT/EN bilingual 52/52 ✅
- **Brasil withTimetable=False**, Belgium withTimetable=True
- Keyword search verified with 6-word correction in app

## LEIA Parallel Integration (2026-12-25) — ✅ MERGED TO MASTER

Branch: `release-candidate-00-05` → merged to `master` (SHA `aa3633b`, updated to `9dc43a2`)

### Delivered (SA1-SA5 integrated + hardening)
- **SA1 Guide/Editorial/09**: Cache isolation by edition+mode+token fingerprint, clearGuideCache on token/edition change, isFetchAborted skips error UI on aborts, setup banner hidden when onboarding completed, admin CRUD routes (PUT/POST) with atomic CAS/409
- **SA2 Nav/Lineup/Favorites**: Permanent Lineup tab, dynamic indicator via --tab-count CSS var, day grouping, "Pick more favorites" CTA, "Other artists" label, swipe queue audited (correct)
- **SA3 LEIA 06/07**: TripSection (travel/checklist/budget/day-of), TripCard (now screen), PearlsCalculator (currency/presets), TransportConflict (stage conflict detection)
- **SA4 LEIA 08 Offline/Privacy**: SW hardened (strict allowlist, deny /admin/ /guides/ auth/no-store), DESIGN.md (immutable manifests), offlineStore.ts (IDB schema/atomic snapshot/rollback)
- **SA5 QA/Audit**: 3 E2E test files (api-smoke, guide-smoke, nav-regression), security audit clean
- **CAS fix**: Atomic SQL WHERE revision=? with meta.changes (not read-then-write); approved edits demote to review; enum/JSON validation
- **CAS HTTP tests**: 7 tests against real D1 (concurrent PATCH race, 404, 409, monotonicity, side-effect-free rejection)
- **Pearls hardening**: Rate starts null (no fake prices), converter disabled until user enters rate, dayBudgets validated (finite, ≥0, ≤10k), key={editionKey} for clean remount, COMMON_ITEMS removed (unsourced prices), disclaimer added
- **Golden T01-T12**: 12 golden path regression tests all passing
- **Privacy**: 8 identity filter tests (cross-tab logout, stale token, SW cache, search draft hiding)
- **Ride**: 3 transport conflict E2E tests
- **i18n**: nav.lineup, lineup.pickMoreFavorites/Sub, lineup.otherArtists, pearls rate/converter labels (EN+PT)
- **Cache-Control**: no-store header on admin GET /guides/:editionSlug
- **Fragment metadata API**: kind + sourceIdsJson support in PATCH fragment endpoint

### Backlog (remaining)
- **GUIDE-VISUAL**: 50/52 visual components live (camp-morning + rest text-only). 12 Wave 2 visuals migrated to offline inline SVG (GuideIcon). Near-complete.
- **Drafts**: 6 remaining draft articles (budget, gru-shuttle, lockers, tent-rental, lineup, metro-night) — do NOT publish without authorization
- **Deploy guard**: 3-layer protection fully integrated. CI uses `DRY_RUN=1 npm run deploy` (guard runs, wrangler never invoked). GUARD_DIST cleared in deploy-web.mjs (test-only override cannot bypass prod guard).
- **Travel tests**: QA-B 53 real-import tests integrated (24 timezone + 29 ride). 17 helper-based tests pending extraction of `timezoneUtils.ts` from TransportConflict.tsx — QA-B preparing patch, do not duplicate.
- **QA-B P1 coverage**: pearlsArithmetic 23 copied functions, defaultPearlRate, walkMin=0, consumptionDays=2 — B preparing real tests.
- **Home/Lineup 404 BR2027**: API by ID works (118 performances), by slug returns 404 (server `getFestival` queries by ID only). Client uses `resolvePersistedFestivalId()` which returns the correct ULID from onboarding. QA-A investigating real onboarding flow.
- **MAP-PHASE-2**: Map implementation — read docs first, don't start before guide closed
- **ARTIST-IMAGES**: 41/118 Brasil artists missing images (source data limitation, not client bug)
- **T2**: Squad "I'm lost" / location consent audit
- **T3**: Map technical plan (admin + public)
- **T4**: Signal script improvement

---

## Leva 3 — Plan Sync, Insert Fix & UX Polish (2026-07-08) — ✅ COMPLETE (v0.57.0)

Source orchestrator: `brain/documents/2026-07-08-plan-sync-ux-orchestrator.md` (+ `…-kickoff-prompt.md`). Julio's **third** usage review — run on an iPhone, across two devices, testing squad sync + map + plan edit flows. Normalized into **F01–F18** (3 P0, 5 P1, 8 P2, 2 P3) with root-cause map. Gates G0→G6, **v0.51.0 → v0.57.0**, executed in one session.

- **G1 `v0.52.0`** ✅ — F01 (insert shows only sets in the time gap), F02 (group events filtered to correct day + positioned chronologically).
- **G2 `v0.53.0`** ✅ — F03 (auto-share ALL local plan days to squad, not just the active day), F13 (Now & Next shows plan — falls forward to next planned day).
- **G3 `v0.54.0`** ✅ — F04 (passive presence publishing from app boot), F05 (global ping banner on all screens).
- **G4 `v0.55.0`** ✅ — F06 (outside-festival banner dismisses on tap), F07 (sticky header z-index > heart icons), F08 (event card shows weekday), F11 (roster as draggable bottom sheet, map full-screen).
- **G5 `v0.56.0`** ✅ — F09 (artist photos in clash picker + add sheet), F10 (unified gap button: fill + add set inline, remove redundant (+)), F12 (double-tap zoom on map), F14 (timetable defaults to main festival day, not The Gathering).
- **G6 `v0.57.0`** ✅ — F15 (lineup day filter → dropdown), F16 (Home squad tab enriched: where-is-everyone + agenda inline), F18 (nav tab renamed Home/Início).

**Outcome:** all 18 issues (F01–F18) resolved. Test suite green: 569 unit, tsc/build clean.

## F17 — Member Profile + 1-on-1 Plan Comparison (2026-07-08) — ✅ COMPLETE (v0.58.0)

Implemented as a standalone feature (post-Leva 3). Council-guided approach (DEC-115): **read-only MemberSheet** (bottom sheet) accessed by tapping any squad member's name/avatar across the app.

- **Domain**: pure `memberCompare.ts` — `comparePlans` (partitions sets into both/only_you/only_them), `compareDaySummary` (per-day badges), `nextSharedSet` (hero).
- **Component**: `MemberSheet.tsx` — draggable bottom sheet with identity header, day picker tabs (overlap dot badges), stats bar (% overlap + count), "next time together" hero, color-coded timeline (purple=both, green=only_you, yellow=only_them).
- **Wiring**: tappable in SquadScreen member list + WhereScreen presence roster.
- **i18n**: 16 keys EN + PT.
- **Tests**: 11 unit tests for all domain functions.
- **Deferred**: "plan together" collaborative editing (future DEC if validated by usage).

## Post-F17 Polish Batch (2026-07-08)

Addressing remaining items from the feedback session:

- **DEC-116 (Aggressive foreground location + Wake Lock)**: Reduced keepalive/min-post intervals for faster stage detection. Added visibility-change flush (posts on app background). Integrated `Wake Lock API` to keep device awake while location sharing is active.
- **Request Share Plan**: New `share_plan` ping kind (server + client). MemberSheet shows "Ask to share plan" button when the member hasn't shared. GlobalPingBanner routes the notification to the share screen (with calendar icon).
- **Resizable Map Roster**: The friends-sheet in the Map is now draggable (peek → half → full) with a grip handle, replacing the fixed `max-height: 38vh`.
- **Share Image Design Brief**: Created comprehensive prompt (`brain/documents/share-image-design-brief.md`) for a design AI to generate the branded share-image template (Story 9:16 + Square 1:1, Amber Glass visual language, full dynamic content spec).

## UX Hardening Batch (2026-07-08)

Second round of fixes post-feedback-review:

- **Squad Plan crash guard**: try-catch around `buildSquadPlan` in `useSquadPlan`; null-check on `plan.blocks` in `SquadPlanScreen`.
- **Sheet drag polish**: `snapping` state isolates CSS transitions to snap-only; velocity incorporated in dismiss logic for natural feel.
- **Meeting radius hidden**: `display: none` on `.meet-ring` — meeting points are exact, no radius circle.
- **Map sheet peek**: `SHEET_PEEK = 72px` — collapsed shows only squad name.
- **Event date limits**: `CreateEventSheet` now respects `minDate`/`maxDate` from festival schedule.
- **Grid heart z-index**: `isolation: isolate` on `.gcard` prevents heart from overlapping sticky day header.
- **One-finger zoom**: double-tap-hold-drag zooms in/out (standard Maps gesture) in `usePanZoom.ts`.
- **Safety alerts global**: `GlobalPingBanner` now polls active safety broadcasts every 15s and shows a prominent red persistent alert (with vibration) on ALL screens when someone triggers "I'm lost".
- **Meeting point sheet overlap**: "Open full map" button moved to `bottom: 36px` with `z-index: 2` to clear the sheet's `-28px` negative margin.
- **Outside banner persists**: dismiss state stored in `sessionStorage` so it survives component re-mounts.

## Leva 2 — Squad Vivo, Localização & Polimento Nativo (2026-06-27) — ✅ COMPLETE & DEPLOYED (v0.51.0 live)

Source orchestrator: `brain/documents/2026-06-27-squad-location-native-orchestrator.md` (+ `…-kickoff-prompt.md`). Julio's **second** usage review — run on a real iPhone, inside a squad, across two devices. Normalized into **E01–E28** (P0/P1/P2) with a code↔fix root-cause map, **5 full + quick inline councils**, and **DEC-089→107**. Gates G0→G10, **v0.42.0 → v0.51.0**, executed in one session (live detail: `FestPilot/dev-log.md`, newest on top). **All DECs APPROVED.**

- **G1 `v0.42.0`** ✅ — native feel: iOS safe-area-correct standalone (no black bottom bar / cramped top) + portrait-only, **and professional system bars on both platforms** (E01/E02/E28, DEC-089/107).
- **G2 `v0.43.0`** ✅ — no black: unified map base across all surfaces (kills black sub-maps) + no black text (E17/E18, DEC-090/091). **DEC-108** (manual deploy strategy) raised here.
- **G3 `v0.44.0`** ✅ — squad honest: "Next up" reads the real plan, CTA reflects existence, i18n of the squad cluster + per-block "Why this?" transparency (E04/E05/E06/E08, DEC-092/093/094/096).
- **G4 `v0.45.0`** ✅ — **squad live** (the central pain): auto re-share on personal-plan change + change history + notify why (server-owned revision/changelog/fan-out) (E07, DEC-095). **⚠️ migration `0016`.**
- **G5 `v0.46.0`** ✅ — location truth: precise pin reaches the squad (separate DTO, squad-scope + TTL) + coarse-visible default on join + group-by-stage (E16/E09/E10, DEC-099/097/098).
- **G6 `v0.47.0`** ✅ — SOS redesign: stop syncs across devices first, then mutual awareness + zoomable map + Now alert + compass when "arrived" (E12/E13/E14/E15, DEC-100/101).
- **G7 `v0.48.0`** ✅ — meeting point: photo lightbox (E19, DEC-102). **E20 mural deferred P2.**
- **G8 `v0.49.0`** ✅ — join (link/QR/scan/code) + i18n ("Timetable"/"Favs") + header name vs avatar (E03/E24/E27/E26, DEC-103/094/104).
- **G9 `v0.50.0`** ✅ — notifications: local on-device (set reminder + leave-by), SW-or-toast, opt-in default-off; server Web Push deferred (E25, DEC-105).
- **G10 `v0.51.0`** ✅ — (P2) "add a squad moment" from the plan, reusing the group-events flow (E21, DEC-106). **E23 already shipped** (squad switcher on Now+Squad); **E11 (zoom) + E22 (agenda reorg) deferred** with an honest record.

**Outcome:** every P0/P1 delivered; P2 = E19 done, E21 done, E23 already shipped, **E11/E20/E22/E23-extra deferred** with records (§12 allows P2 done-or-deferred). Invariance held (`buildSquadPlan` sets-only, regression test green). No non-negotiable (N1–N7) broken.

**Production (deployed 2026-06-27, verified):** the full leva is **live**. **D1 migration `0016`** applied to remote (`festpilot`, `e6753623…`) — additive only (`group_member.plan_revision` + `group_plan_change` table + 2 indexes). **Worker** `festpilot` deployed (version `6fff8f69-b2e3-4260-9970-14ac17833ff5`, bindings DB/GROUP_ROOM/MEDIA, cron `0 */6`) → `festpilot.trippilot.workers.dev` returns `{name:"FestPilot API",ok:true}`. **Pages** deploy `76856650` on the production branch `master` → `festpilot.pages.dev` serves the new bundle `index-Clh7mXz3.js` and `/maps/…webp` returns `image/webp`. Account `e146e88b…`. The agent ran the deploy at Julio's explicit request (DEC-108 flip condition met).

**Next (Julio):** the only open DoD item is the **§15 on-device smoke** (iOS PWA install + Android) of the key journeys — squad live re-share + change history, precise pin (squad-scope + TTL), SOS stop-syncs-first, photo lightbox, join by QR/code, local notifications opt-in, "add a squad moment", and the native portrait feel (no black bar / system bars).

---

## Review & Polish wave (2026-06-27) — COMPLETE & DEPLOYED

Source orchestrator: `brain/documents/2026-06-27-review-polish-orchestrator.md`. Live execution detail: `FestPilot/dev-log.md` (newest on top). Drove **DEC-075→088** (all **APPROVED**); fixed every issue in Julio's 2026-06-27 usage review (D01–D26) without rebuilding what already worked.

- **G1 `v0.32.0`** — surgical bugs: sheets/menus portaled to `body` + `position:fixed` (D05/D06), circular home avatar with no amber bleed (D10), walk opens the exact tapped transition (D07).
- **G2 `v0.33.0`** — map cover-fit (no black border, tinted letterbox, D03) + redesigned glass stage markers/labels (D02).
- **G3 `v0.34.0`** — crisp progressive map base (kills zoom pixelation, D01) — closed "the main alert".
- **G4 `v0.35.0`** — i18n on every screen (D04, DEC-082); "Squad" stays "Squad".
- **G5 `v0.36.0`** — share poster v2: all sets (pagination/2-col), DJ photos (initials fallback on CORS), real clashes, story/square, final URL (D08/D26).
- **G6 `v0.37.0`** — insert between any two plan cards with a time-source choice (D09); single/adjustable/splittable walk outside Edit (D17/D18) — **closed P0**.
- **G7 `v0.38.0`** — timetable/lineup: stages by favorites (D12), stronger gridlines (D13), Lock-in reflects planned state (D14), one-step pinch + animation (D15), collapsible favorites (D16), tab haptics (D19).
- **G8 `v0.39.0`** — system bars: dynamic `theme-color` per palette + safe-area audit + documented native status-bar plan (D11) — **closed P1**.
- **G9 `v0.40.0`** — squad parity: "Next up" (D20) + My plan/Squad tabs on Now (D24), home reorg (D21), plan = My Plan timeline (D22), agenda interleaved render-only (D23) — `buildSquadPlan` stays sets-only (regression test).
- **G10 `v0.41.0`** — festival name on the home with no ellipsis: shrink-to-fit + two-line fallback (D25, DEC-087) — **closed the wave**.

**Production (deployed 2026-06-27, verified):** web **v0.41.0** at `festpilot.pages.dev` (deploy `74546e8b`, master); Worker unchanged (frontend-only wave); D1 through migration **0015**. Tests: **734 unit (496 web + 238 server) · e2e 34/34 · `typecheck`/`build` clean**. Invariants held: plan zero-overlap, `buildSquadPlan` sets-only, coarse presence, portaled/fixed sheets, nothing baked into the map.

**Next:** this wave's DoD is fully TRUE. Julio's manual on-device smoke surfaced a **second usage review** → now authored as **Leva 2** (see the section at the top of this file). The §15 manual smoke of this wave is superseded by Leva 2's own smoke matrix.

---

## Native-polish roadmap + improvement rounds (2026-06-26) — COMPLETE & DEPLOYED

Source roadmap: `brain/documents/2026-06-26-native-polish-and-features-roadmap.md`. Live execution detail: `FestPilot/dev-log.md` (newest entries on top).

**Phases 5–10 (native polish & features) — shipped, v0.24.0 → v0.30.0:** group events (`group_event`, fixed-time squad commitments, D1 migration **0015**), a personal **+ squad home** (gated "Squad now" card), unified **toasts/feedback** (favorite, lock, errors), and an **a11y/perf/responsive audit** with P0–P2 fixes + report (Phase 10a `v0.29.0`, 10b `v0.30.0`). Post-phase **general review**: server + web suites, builds, 3-flow smoke, zero regressions, group-lock guardrail (e2e 30/30).

**11 council-guided improvement rounds (R1–R11) — additive, no regressions, nothing removed:**
- **R1** PERF code-split per cluster (initial bundle 555→~360 kB) · `v0.31.0`
- **R2** `StagePickSheet` drag-to-dismiss (full sheet parity) · `v0.31.1`
- **R3** touch a11y (≈44px tap targets) · `v0.31.2`
- **R4** PERF idle-prefetch of the lazy Map/Squad chunks · `v0.31.3`
- **R5** RESILIENCE app-wide `ErrorBoundary` (no blank screen on a failed lazy chunk) · `v0.31.4`
- **R6** SPA-navigation a11y (route announcer + skip-to-content + per-route title) · `v0.31.5`
- **R7** e2e hardening (shared freeze fixture via `addInitScript` → killed the `addStyleTag`/SW-reload race across 18 specs) · test-only, no bump
- **R8** A11y: keyboard **focus-trap** in the base `Sheet` (completes the WAI-ARIA modal-dialog pattern; benefits every sheet) · `v0.31.6`
- **R9** e2e determinism: SW-settle in the shared fixture (wait for the worker to control the page after `goto`, fidelity-preserving) + a resolver-load guard in the myplan spec → **killed the last flake** (suite 30/30 with zero flaky, no longer leaning on `retries:1`) · test-only, no bump
- **R10** regression net: math-verification unit tests for previously-untested pure logic — `domain/planSlot` (effective interval), `lib/format` (timezone time/day + stage colors), `lib/ulid` (base32) → **web unit 411 → 439** · test-only, no bump
- **R11** regression net (server): tests for `ingest/hash` (canonical SHA-256 vectors) and the `db/ids` ULID (twin of the web one) → **server unit 231 → 238** · test-only, no bump

**Production (deployed 2026-06-26, verified):** web **v0.31.6** at `festpilot.pages.dev` (deploy `d276f936`); Worker at `festpilot.trippilot.workers.dev` (healthy); D1 through migration **0015**. Prod smoke green (`/api/health`, `/festivals/:id/lineup|stages|map`, SPA routes 200). Tests: **677 unit (439 web + 238 server) · e2e 30/30 with zero flaky (R9 closed the last race) · builds OK**.

**Next (needs Julio):** safe-polish ceiling reached, e2e deterministic, and web + server pure logic covered (677 unit). **Fact-check (2026-06-26):** the lineup screen already ships search + favorites/day filters (`web/src/routes/LineupScreen.tsx`) — the "lineup search" idea floated as a future feature in earlier notes is **already built**, not a gap. There is no obvious unbuilt feature to pick autonomously; any genuinely new direction now needs Julio to name it (with a decision-log entry).

---

> Last updated: 2026-06-24 (review-remediation pass **COMPLETE** — **R0–R11 all CLOSED**; admin back-office live, app **v0.14.0**; **R11.1c REOPENED + DONE** per DEC-063/064 — festival onboarding/management + map editor live; only POI editor + travel-matrix still deferred → V1.1)

## Review-Remediation Pass (2026-06-24) — ACTIVE

V1 is built and live; this pass hardens it against the live-app review (orchestrator
`documents/2026-06-24-v1-review-remediation-orchestrator.md`, gates R0→R11, P0 first). Live execution state is
`FestPilot/dev-log.md`. **Done so far: ALL P0 COMPLETE — R0 (setup) ✅ · R1 (data/logic) ✅ · R2 (map) ✅ · R3 (perf)
✅ · R4 (nav/data-states) ✅ — all CLOSED.** R1: festival-day derived as a contiguous midnight-crossing block
(DEC-048), Lock-in clashes now offer only true overlaps of the anchor (the headline bug), artist photos re-ingested +
live (DEC-061). R2: pan-clamp + safe-area fit, **interactive vector stage overlay** with a now-playing/next sheet on a
**de-baked** label-free base (DEC-050), **real coarse squad presence** on the map with an honest **out-of-venue** state
+ "show festival map" button (DEC-051/058), and a **zoomable** meeting-spot picker. R3: **shared lineup cache**
(stale-while-revalidate) — instant tab switches, no refetch/reparse. R4: API exposes the honest **data-state**
(`hasLineup`/`hasTimetable`, DEC-052); a discoverable **Timetable⇆Lineup switch** that defaults to Lineup before the
schedule is out (DEC-049); a **revisit-favorites banner** when the lineup changes (DEC-048/052); and **suggest-a-festival**
capture with an admin inbox (DEC-055). **R5 (P1 favorites) ✅ CLOSED:** a lightweight **identity** (name + optional
email, no password) at first run, persisted locally and synced to the server for metrics with country from
`CF-IPCountry` (DEC-060, migration 0010); a **real swipe** drag gesture with a first-use hint (buttons kept); a **grid**
pick mode that writes the same favorites store; **per-day grouping + per-day progress** with an intent explainer
(DEC-048); and **artist photos on every surface** via a shared `<ArtistPhoto>` (CDN `?width=` right-sizing + placeholder,
DEC-061). App **v0.10.0**, deployed to Production; Worker redeployed (identity metrics) + remote D1 migration 0010.
**R6 (P1 Now & Next) ✅ CLOSED:** the home is now **sourced, never arbitrary** (DEC-022) — the active day's locked **My
Plan** first (rich NOW + live LEAVE-IN hero), else the user's **favorites in chronological order** (now/next/later via the
new pure `chronoNowNext`), else an **honest empty state** that points to the lineup. App **v0.10.1**, deployed to
Production (frontend-only; Worker unchanged).
**R7 (P1 Timetable & Lineup polish) ✅ CLOSED:** set cards now use **one thin top stage-color line** (no doubled/bottom
line), centered heart and photos; discreet hour + **half-hour gridlines** with a Grid toggle (pure `gridLines` in
`domain/timetable.ts`); a small inset so **back-to-back sets** don't glue; and a **compact top bar** (smaller title,
single non-wrapping day row) so controls don't steal grid height. App **v0.10.2**, deployed to Production (frontend-only).
**R8 (P1 My Plan editable) ✅ CLOSED:** the locked plan is editable in place — tap a set for **Swap / Remove / View on
map**, or **Add a set** from a picker that only offers acts that fit. New pure `domain/planEdit.ts`
(`removeFromPlan`/`addToPlan`/`swapInPlan` + `fittingAdds`/`fittingSwaps`) keeps the plan **zero-overlap by construction**;
walk/break chips recompute after each edit. App **v0.10.3**, deployed to Production (frontend-only; Worker unchanged).
**R9 (P1 Squad) ✅ CLOSED:** **multiple squads** with a top switcher (data isolated per group); **honest hero copy** (dropped
the un-deliverable promises); a real **profile photo on Cloudflare R2** with a coloured-initials fallback, plus a **custom
emoji** for squads (DEC-059); **auto-share** plan + favorites on join via a one-time confirm + Settings opt-out (DEC-054);
a **real venue mini-map** on "Where's the squad" (day/night base + squad plotted) while precise sharing keeps the gradient;
**richer meeting cards** with a creator attribution + an optional **meeting-spot photo on R2** (DEC-047); and a denser squad
home (live count + avatar stack). One R2 media adapter + a D1 `media_object` quota ledger backs both photo kinds; client-side
compression keeps uploads small. App **v0.11.0**, deployed to Production; Worker redeployed (R2 binding + media routes + `photoUrl`).
**R10 (P1 Settings/polish) ✅ CLOSED — ALL P1 DONE:** a real **i18n** layer (`web/src/i18n`) with **EN as the source of truth**
and **PT as an overlay**, a pure `translate()` with EN fallback and a reactive `useT()` so the **language switch changes the
app live** (persisted); a genuine **PWA install** (captures `beforeinstallprompt`, iOS Add-to-Home steps, installed-state
detection) and an **honest update check** — the SW is registered version-stamped (`/sw.js?v=<APP_VERSION>`), no longer
`skipWaiting`s on install, and the Offline screen surfaces a real "update ready → reload"; an **About** screen with a build
date + reachable Privacy/Offline links + data-source credit; and an app-feel pass — global **no-text-selection**
(`-webkit-touch-callout` off, inputs exempt) + a WCAG **`readableInkOn()`** contrast helper applied to every initial-avatar
so ink never falls below AA on dark colours. App **v0.12.0**, deployed to Production (frontend-only; Worker unchanged at
`b5f9ce0d`).
**R11 (Admin back-office, DEC-057) ✅ CLOSED — the review-remediation pass is COMPLETE (R0–R11 all done):** a single guarded
admin back-office at `/admin`, one Hono sub-app behind `requireAdmin` (`x-admin-token` === the `ADMIN_TOKEN` secret,
**fail-closed**). It ships **Festivals overview** (KPIs + per-festival health), a **Lineup & timetable dashboard**, a
**Data-source registry** per festival (origin official_page/manual/ai_assisted + capture method, prefilled from the operational
`lineup_source`; migration 0012), a **Festival-suggestions inbox** (DEC-055), **Usage metrics + free-tier runway**, and a
**Live test console**. The metrics engine is **honest by construction**: a **pure, unit-tested** `runway.ts` estimates days-left
against verified Cloudflare free-tier limits (Workers 100k req/day · D1 5M reads / 100k writes / 5GB · R2 10GB + 1M/10M ops;
cumulative vs daily), `metricsRepo.ts` reports **only first-party measured** data (real users **excluding `is_test`**, country +
last-seen, R2 bytes from the `media_object` ledger, `me_touch` app-activity; migration 0013 adds `app_user.is_test` +
`usage_counter`), and any platform figure that needs the CF Analytics token is surfaced as a **`locked` service — never
fabricated**. The **test console** spawns `is_test=1` members into a real squad and drives their presence through the **real**
`recordFix`/`GroupRoom` pipeline (so they appear live on "Where's everyone", badged **`test`** via `isTest` on
`PresenceMemberDto`), then **purges** every test entity FK-safe — so rehearsing the map never pollutes real metrics. App
**v0.13.0**, deployed to Production; **Worker redeployed** (`a83f97e3`, admin routes + metrics + test console + `me_touch`);
remote D1 migrations **0012 + 0013** applied. Tests: **server 183 + web 256 unit · e2e 30/30 · build OK**.
**R11.1c REOPENED + CLOSED (DEC-063/064) ✅:** Julio reversed the DEC-062 deferral and asked for a complete, well-functioning
admin to **add and manage new festivals** plus the map tools, verified in a real browser. With the `plugin-browse-browser`
daemon unavailable in this WSL env, verification runs on **headless Playwright** screenshot scripts (the same engine already
green for e2e). Shipped: (1) **festival onboarding & management** — "add a festival" registers its official lineup page and
runs the **existing parametric ingest** (no new scraper, no hardcoded lineup; honest 502 if a page can't be resolved), with
per-festival + bulk **re-import** and **edit name/timezone**; the cron + "re-import all" now iterate **every** registered
festival. (2) **Map editor** — upload a base raster to **R2**, **georeference** it from ≥3 control points (ported least-squares
`fitAffine`/`residual` → 6-coeff affine + pixel-error readout), **place each stage** (numeric or click-the-map) over a live
`geoToSvg` preview, and save the `MapTransformDoc` the app actually consumes (revision auto-bump); reachable per-festival via a
contextual **Map** action. **Still deferred → V1.1 (DEC-064): the POI editor + travel-time matrix** — their tables have **no
client consumer** today, so building them now would be a dead surface; map **ART** generation stays the local Node spike (a
Worker can't render cartography). App **v0.14.0**, deployed to Production; **Worker redeployed** (`57b3f511`, festival +
multi-festival ingest + map routes). Tests: **server 197 + web 259 unit · build OK · production map-editor smoke green (0 errors)**.

## How we build from here (the orchestrator)

**The master execution plan is `documents/2026-06-23-v1-implementation-orchestrator.md`** — the single source of
*execution* truth (phase/gate order, tests, deploys, git/commits, services, autonomy constraints), modeled on
TripPilot's `implementation-prompt.md`. The live execution state lives in **`FestPilot/dev-log.md`**. The brain
stays the *product* truth; the orchestrator is the *how/when/test/ship* truth. **Git is initialized** (`master`).
Next executable work = the orchestrator's **Phase 0** (git baseline → slim map SVG → R2 + `GET /api/festivals/:id/map`
→ point `web` at the API → live Cloudflare bring-up).

## Phase

**Phase 1 (Foundation & Lineup Spine) — backend BUILT & TESTED; frontend STARTED.** The Cloudflare Worker now ingests, normalizes, stores, auto-updates (cron) and serves the Tomorrowland lineup from **D1**, with the **full V1 schema** (28 tables) designed up front. The **PWA app shell exists** (`web/`, Vite+React+TS) with its first screen — the **georeferenced map view** (SVG + affine, live presence overlay, day/night) — and there is a working **admin map editor** (`spikes/map-art/admin`, drag pins → generate). The two hardest data problems were de-risked by spikes; the V1 work is a **6-phase plan** (`implementation-phases.md` + `ai-execution-guide.md`). **Path-to-launch checklist + open decisions: `documents/2026-06-23-path-to-launch.md`.** The project runs **inline, single-agent, no subagents**.

### Codebase (new)
`FestPilot/` is an **npm-workspaces root**. `FestPilot/server/` = the Worker (Hono API + cron ingestion + D1). Scripts at the root: `npm run typecheck | test | build` (fan out to workspaces). **25 tests green**, `tsc` clean, Worker bundles (`wrangler --dry-run`).

## Done

- [x] Created repo `festival-copilot/` and copied `.cursor/` (rules, skills, doc-generator tools — no node_modules), `.agents/` design skills, `.github/` CI.
- [x] Adapted config to FestPilot (project-brain rule, brain-organizer skill, techlead, scope-template, app-design/test-routing paths, docs indexes reset, CI working-directory, README, .gitignore).
- [x] **Removed the 11 subagent personas** (`.cursor/agents/`) and cleaned every dangling reference — the project runs **inline, single-agent, no subagents** (per `inline-council-no-subagents.mdc`), finishing with AskQuestion (`never-end-chat.mdc`).
- [x] Created the brain: `README.md`, **`product-spec.md` (the first document)**, `decision-log.md`, `technical-direction.md`.
- [x] Saved the lineup data-source study in `research/`, the raw definition source in `research/base.txt`.
- [x] **Imported the Tomorrowland map seed** (KML → 10 stages matched + DreamVille areas) into `research/assets/` + study `research/2026-06-23-festival-map-seed-kml.md` (DEC-021).
- [x] **Ran the discovery councils** (brainstorm + stack/backend + group mechanics) → `documents/2026-06-23-discovery-councils-and-decisions.md`; advanced DEC-003/004/013/015 to APPROVED and added DEC-021/DEC-022.
- [x] **Validated both data spikes** (TypeScript, `tsc` clean): lineup ingestion (`spikes/lineup-ingestion/`, 813 perfs / 15 stages, all quirks handled) and map import (`spikes/map-import/`, 10/15 stages auto-matched + admin verify map).
- [x] **Wrote the V1 phase plan** (`/phases`): `implementation-phases.md` (6 phases, scored, tiered, with AI briefs) + `ai-execution-guide.md` (per-phase prompt templates).
- [x] **Phase 1 backend — Foundation & Lineup Spine (BUILT):**
  - npm-workspaces scaffold (`FestPilot/package.json` + `server/`), `wrangler.toml` (D1 binding + cron), tsconfig/vitest.
  - **Full V1 D1 schema** (`server/migrations/0001_init.sql`, 28 tables) from `documents/v1-data-model-d1-schema.md`.
  - Ported the validated spike logic verbatim → `server/src/lineup/` (resolver/normalize/types).
  - **Ingestion pipeline** (`server/src/ingest/`): hash (change detection) → fetch (resolve event+uuid, never hardcoded) → normalize → diff (added/removed/time/stage/artist) → idempotent D1 upsert (mark-inactive on removal) → record run/changes → bump `lineup_revision`.
  - **Read API** (Hono, `server/src/api/`): `GET /api/festivals`, `/festivals/:id/lineup`, `/festivals/:id/stages`; guarded `POST /admin/ingest`; `scheduled` cron handler.
  - **25 tests green** (resolver, normalize, diff, ingest orchestration, **real-migration D1 integration via sql.js**): correct UTC instants, +1s stripped, midnight handled, idempotent re-run, removed→inactive + revision bump. `tsc` clean; Worker bundles.
- [x] **Map generator productized (DEC-034)** — `spikes/map-art` is a one-call engine (`generateMap`) for any venue; added the **admin map editor** (`spikes/map-art/admin`, `npm run admin`): drag/name/verify stage pins → generate → preview day/night → export `MapInput`. Generator is Node-only (resvg/curl).
- [x] **PWA app shell started** — `web/` workspace (Vite+React+TS); first screen = the **georeferenced map view** (loads the generated **SVG + transform**, pan/zoom/pinch, **live presence overlay** via the affine, **day/night** auto+manual, **coarse stage labels** for privacy; mock presence). Builds + typechecks; dev via `npm run dev:web`.

## Open Decisions (remaining)

**None blocking.** All V1 scope is decided (2026-06-23): **DEC-023** APPROVED — **all 6 phases MUST SHIP in V1** (live presence + meeting points are non-negotiable); **DEC-013** — a pinned **group board** is in V1 (no real-time chat); **DEC-022** essentials all ship, distributed across phases. Further decisions arise per phase during the build.

**Resolved (2026-06-23):** DEC-002 (FestPilot), DEC-003 (stack), DEC-004 (backend), DEC-005 ("My Plan"/"Lock in"), DEC-013 (group mechanics + board), DEC-015 (privacy), DEC-021 (map seed), DEC-022 (V1 essentials), DEC-023 (all-MUST V1 + 6-phase order), DEC-024 (auth = Firebase, anonymous-first + social upgrade).

## Next Immediate Steps (proposed)

1. ✅ **Lineup ingestion spike (DONE)** — `spikes/lineup-ingestion/`: resolve event+uuid → CDN URLs → normalize **813 performances / 15 stages** (W1+W2); +1s fixed on all, 53 midnight-crossing, 0 orphan stages; clash detection + sample queries pass; `tsc` clean.
2. ✅ **Map import spike (DONE)** — `spikes/map-import/`: parse KML (47 features), auto-match **10/15 stages** (9 high + 1 alias), flag 5 old venues, list 5 stages for manual placement; emits `out/admin-verify.html` + `imported-features.json`; `tsc` clean.
3. ✅ **V1 phase plan (DONE)** — `implementation-phases.md` (6 phases) + `ai-execution-guide.md`.
4. ✅ **Phase 1 backend (DONE)** — Worker ingestion + full D1 schema + read API + cron, 25 tests green.
5. **Phase 1 frontend (NEXT)** — scaffold the **PWA app shell** (Vite + React + TS) that reads `/api/festivals` + `/festivals/:id/lineup` and renders the raw lineup (UC-03); add the `web` workspace + service-worker groundwork.
6. **Live D1 acceptance** (needs network): `wrangler d1 create festpilot` → paste `database_id` → `npm run db:migrate:local` → `wrangler dev` → `POST /admin/ingest` to ingest the live Tomorrowland lineup end-to-end. (Offline, this path is fully covered by the sql.js integration test.)
7. **Then Phase 2** (Favorites & "Lock in") — or finish the `/design` track first.
8. **UI direction discovery (ADVANCED)** — questionnaire answered (`documents/2026-06-23-ui-direction-discovery.md`) → **UI DNA + 3 directions** (`documents/2026-06-23-ui-dna-and-directions.md`) → **16 HTML prototypes** in `brain/wireframes/directions/`. Julio **chose "Amber Glass"** (DEC-025) and reviewed prototypes. **Locked UI decisions** captured in `documents/2026-06-23-ui-decisions-locked.md` (DEC-025→DEC-029): Amber Glass identity, Lineup≠Timetable nomenclature, Timetable layout/card model (TML-style, `15e-amber-timetable-tml.html`), onboarding festival→week→days pre-step, Lock in multi-option + nearby search. **NEXT (UI):** prototype the full onboarding flow (festival→week→days→favorite), add artist-search to Lock in, then consolidate into `design-system.md`.

## Notes

- Tomorrowland Belgium 2026 is the reference festival (DEC-020); the model is designed to generalize.
- The big architectural difference vs TripPilot: FestPilot is **not** local-first — it needs a backend (Cloudflare, DEC-004) for groups, presence, push, and the lineup updater.
- Stack is web-first React/TS + Capacitor (DEC-003): Pillars 1–2 can ship as a PWA before the native shell is needed.
