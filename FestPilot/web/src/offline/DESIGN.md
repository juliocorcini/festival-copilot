# Offline snapshots & privacy — design (LEIA step 08)

**Status:** design + client IDB layer only. Service worker hardening is in `web/public/sw.js`. UI (“Prepare offline”), staged SW prime, and read paths are **coordinator** work.

## Goals

1. **Immutable manifests** — each offline package is a versioned, read-only snapshot. Updates create a new manifest; rollback switches the active pointer.
2. **Privacy** — no favorites, plans, identity, admin tokens, drafts, or live location in SW Cache Storage or offline IDB.
3. **Honest offline** — without an explicit prepare flow, the app shell may work offline; festival content requires a confirmed snapshot.
4. **Reconnect** — detect stale server revision vs active manifest; user chooses update or keep local copy.

---

## Data model — IndexedDB

**Database:** `festpilot-offline`  
**Version:** `1` (bump only with additive migrations documented here)

### Object stores

| Store | Key | Value | Notes |
|-------|-----|-------|-------|
| `meta` | string | `MetaRecord` | Singleton keys: `active_manifest_id`, `previous_manifest_id`, `last_wipe_at` |
| `manifests` | `manifestId` | `OfflineManifest` | Immutable row once `status === "active"` |
| `lineup_cache` | `[manifestId, cacheKey]` | `LineupCacheRecord` | `cacheKey` = `JSON.stringify([festivalId, weekend, day])` |
| `map_cache` | `[manifestId, festivalId]` | `MapCacheRecord` | Affine doc + stage geo + transform refs |
| `translations_cache` | `[manifestId, lang]` | `TranslationsCacheRecord` | Public UI strings slice for offline guide (not i18n source file) |
| `guide_index_cache` | `[manifestId, editionSlug, lang]` | `GuideIndexRecord` | **Published** manifest + article index only |
| `guide_article_cache` | `[manifestId, editionSlug, lang, articleSlug]` | `GuideArticleRecord` | **Published** article body + public sources |
| `shell_refs` | `[manifestId, url]` | `ShellRefRecord` | Logical list of same-origin URLs prepared with this manifest (SW owns bytes) |

Types live in `types.ts` and `offlineStore.ts`.

### `OfflineManifest` (immutable after activation)

```ts
interface OfflineManifest {
  id: string;                    // uuid
  editionKey: string;            // e.g. festival slug or stable edition key
  festivalId: string | null;     // API id when known
  lang: "en" | "pt" | "both";
  formatVersion: 1;
  lineupRevision: number | null;
  guideRevision: number | null;
  createdAt: number;             // epoch ms
  activatedAt: number | null;
  status: "staging" | "active" | "superseded" | "failed";
  byteEstimate: number;          // advisory
  previousManifestId: string | null;
  contentFlags: {
    shell: boolean;
    lineup: boolean;
    map: boolean;
    translations: boolean;
    guide: boolean;
  };
}
```

**Immutability rule:** While `status === "staging"`, writers may populate child stores. On `activateManifest(id)`, set `status: "active"`, `activatedAt`, and reject further writes to any key prefixed with that `manifestId` (enforced in `offlineStore` helpers).

New data → `createManifest()` → populate in one transaction → `activateManifest()`. Never mutate rows for an active manifest.

---

## Activation & rollback flow

```mermaid
sequenceDiagram
  participant UI as Prepare UI (future)
  participant IDB as offlineStore
  participant SW as Service Worker

  UI->>SW: PRIME_OFFLINE_STAGED (urls) [future]
  SW-->>UI: snapshot cache name + count
  UI->>IDB: createManifest(staging)
  UI->>IDB: saveSnapshotAtomic(manifestId, payload)
  UI->>IDB: activateManifest(manifestId)
  IDB->>IDB: meta.active := id; old.active := superseded
  UI->>SW: CLEANUP_SNAPSHOT (old cache name) [future]

  Note over UI,IDB: Rollback
  UI->>IDB: rollbackManifest()
  IDB->>IDB: active := previous; superseded := active
```

1. **Staging** — `createManifest()` inserts `status: "staging"`. All lineup/map/guide rows use this `manifestId`.
2. **Atomic snapshot** — `saveSnapshotAtomic()` runs a single `readwrite` transaction across `lineup_cache`, `map_cache`, `translations_cache`, `guide_*`, and `shell_refs`.
3. **Activate** — `activateManifest(manifestId)` in one transaction:
   - Read `meta.active_manifest_id` → store as `previous_manifest_id`.
   - Mark prior active manifest `superseded`.
   - Set new manifest `active` + `activatedAt`.
   - Update meta pointers.
4. **Rollback** — `rollbackManifest()`:
   - Requires `meta.previous_manifest_id`.
   - Mark current active `superseded`, restore previous to `active`, swap meta pointers.
   - Does **not** delete superseded manifest rows (disk reclaim is explicit “Remove offline copy”).
5. **Failure** — failed staging: `status: "failed"`; delete staging rows in a cleanup transaction (coordinator). SW staging discard remains SW-side (see abafad5 pattern).

SW snapshot caches (future prime) and IDB manifest **must** commit in order: SW populates Cache Storage → IDB `saveSnapshotAtomic` → `activateManifest` → SW `CLEANUP_SNAPSHOT` for old cache.

---

## What each manifest contains

| Domain | Stored in | Source | Excluded |
|--------|-----------|--------|----------|
| App shell | SW `*-shell`, `*-assets` | `/`, `/index.html`, `/assets/*`, icons, map rasters | Dynamic HTML, auth routes |
| Lineup | IDB `lineup_cache` | `GET /api/festivals/{id}/lineup` (public) | User favorites/plans |
| Map | IDB `map_cache` + SW same-origin `/maps/*` | Public map API + static art | Private meet photos |
| Translations | IDB `translations_cache` | Published guide/i18n **subset** bundled at prepare time | Full dev catalog, drafts |
| Guide | IDB `guide_*` | `GET /api/guides/...` **published** revision only | Admin preview, drafts |
| Photos | SW `*-photos*` | Allowlisted CDNs only | Any URL with auth |

**Not in offline package:** `fp.store.v1` contents (favorites, plans, profile), squad position, invites, admin token (except existing `fp.admin.token.v1` in localStorage by separate policy), draft guide HTML, search queries, telemetry.

---

## Size estimates (per festival, advisory)

Assumptions: one edition, EN+PT guide (~40 articles), full lineup (~500 acts), Deschorre-scale map, 200 artist photos pinned.

| Component | Estimate |
|-----------|----------|
| App shell + JS/CSS chunks (SW) | 2–4 MB |
| Lineup JSON (all weekends) | 400 KB–1.2 MB |
| Map JSON + transform | 50–150 KB |
| Map WebP (day + night) | 1–3 MB |
| Guide index + articles (EN+PT) | 200 KB–800 KB |
| Translation bundle slice | 100–300 KB |
| Artist photos (200 × ~80 KB, SW cap 300) | 8–16 MB (dominant) |
| IDB structured total | ~1–3 MB (without photos) |
| **Total typical** | **12–25 MB** |

Tomorrowland-scale multi-weekend + larger guide may approach **30–40 MB**; enforce quota errors in UI (coordinator).

---

## Service worker contract (current hardening)

- **Allowlist-only** caching: same-origin shell/assets/icons/maps; photo CDNs only cross-origin.
- **Never cache:** non-GET, `Authorization`, `Cache-Control: no-store`, non-200, redirects, `/admin/*`, `/guides/*` paths, any API origin.
- **Concurrency:** `withCacheLock` serializes `cache.put` / cap enforcement.
- **Future:** reintroduce `PRIME_OFFLINE_STAGED` + snapshot pointer only with the same allowlist and `safeCachePut` (reference: commit `abafad5`, not cherry-picked).

---

## Reconnect flow (design)

```mermaid
flowchart TD
  A[navigator.onLine true] --> B{Active manifest?}
  B -->|no| C[Online-only / show prepare CTA]
  B -->|yes| D[HEAD or GET revision headers]
  D --> E{Server revision newer?}
  E -->|no| F[Silent OK]
  E -->|yes| G[Banner: Update available]
  G --> H[User: Update]
  G --> I[User: Keep offline copy]
  H --> J[New staging manifest + SW prime]
  I --> F
```

- **Stale detection:** Compare `OfflineManifest.lineupRevision` / `guideRevision` with live `FestivalDto.revision` and guide manifest ETag/revision (coordinator fetches).
- **Withdrawn content:** If server reports article withdrawn, mark inactive in a **new** manifest only; active manifest stays immutable until user updates (LEIA: once withdrawal received, invalidate index — implementation clears search/saved in coordinator).
- **Deep links offline:** SPA shell from SW + coordinator reads active manifest from IDB for route data; `/f/{slug}/guide/{article}` resolves against `guide_article_cache` when network fails.
- **Manual edits:** Trip tasks in local store are not overwritten on reconnect without explicit merge UI (step 06/08).

---

## Logout / clear offline

`clearAllOfflineData()` (in `offlineStore.ts`):

1. `indexedDB.deleteDatabase` or wipe all stores + meta.
2. Post `CLEAR_OFFLINE_CACHES` to SW (coordinator wires message) to delete `festpilot-*` caches except optionally current shell if app still installed.
3. Does **not** clear `fp.store.v1` unless product asks for full reset (separate action).

---

## Integration points for coordinator

| Hook | Module | Action |
|------|--------|--------|
| Settings / Offline screen | `offlineStore` + existing `data/offline.ts` | Replace status probes with manifest-aware status |
| Prepare button | `primeOfflineStaged` (restore in `data/offline.ts`) + `saveSnapshotAtomic` | After SW OK, write IDB, `activateManifest`, `cleanupOldSnapshot` |
| Edition switch | `getActiveManifest()` | Block stale edition UI; prompt prepare |
| `useLineup` fallback | read `lineup_cache` for active manifest when offline | Not in this task |
| Guide routes | `guide_*_cache` | Published content only |
| Logout | `clearAllOfflineData()` | Privacy wipe |
| Reconnect banner | compare revisions | User choice |
| Tests `[FP08-OFFLINE]` `[FP08-PRIVACY]` | Playwright: inspect caches + IDB for forbidden keys | per LEIA |

---

## Privacy audit summary

| Location | Allowed | Forbidden |
|----------|---------|-----------|
| IDB `festpilot-offline` | Public lineup, map, published guide, translation slice, manifest metadata | Favorites, plans, profile, tokens, drafts, position, invite payloads |
| SW Cache Storage | Shell, `/assets`, `/icons`, `/maps`, allowlisted photos | API bodies, `/admin`, `/guides` paths, auth responses |
| localStorage (unchanged) | `fp.store.v1`, `fp.admin.token.v1` per existing policy | Must not duplicate admin/drafts into IDB/SW |

---

## Migration notes

- **IDB v1 → v2:** Add stores only; never rewrite active manifest payloads in place.
- **SW version bump:** `?v=` query still rotates `festpilot-{v}-*` caches on activate; offline snapshots use separate versioned cache names when staged prime returns.