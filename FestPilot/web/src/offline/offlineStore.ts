/**
 * IndexedDB offline manifests — immutable snapshots of public festival data only.
 * See `DESIGN.md` for activation, rollback, and privacy rules.
 */
import {
  META_ACTIVE,
  META_LAST_WIPE,
  META_PREVIOUS,
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  STORE_GUIDE_ARTICLE,
  STORE_GUIDE_INDEX,
  STORE_LINEUP,
  STORE_MANIFESTS,
  STORE_MAP,
  STORE_META,
  STORE_SHELL_REFS,
  STORE_TRANSLATIONS,
  type CreateManifestInput,
  type MetaRecord,
  type OfflineContentFlags,
  type OfflineManifest,
  type SnapshotPayload,
} from "./types";

const DEFAULT_FLAGS: OfflineContentFlags = {
  shell: false,
  lineup: false,
  map: false,
  translations: false,
  guide: false,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function uuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "fp-offline-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

function assertStagingWritable(manifest: OfflineManifest | undefined, manifestId: string): OfflineManifest {
  if (!manifest) throw new Error("manifest_not_found");
  if (manifest.id !== manifestId) throw new Error("manifest_id_mismatch");
  if (manifest.status !== "staging") throw new Error("manifest_not_staging");
  return manifest;
}

function openRequest(req: IDBOpenDBRequest): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    req.onerror = () => reject(req.error ?? new Error("idb_open_failed"));
    req.onsuccess = () => resolve(req.result);
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("idb_tx_failed"));
    tx.onabort = () => reject(tx.error ?? new Error("idb_tx_aborted"));
  });
}

function upgradeOfflineDB(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(STORE_META)) {
    db.createObjectStore(STORE_META, { keyPath: "key" });
  }
  if (!db.objectStoreNames.contains(STORE_MANIFESTS)) {
    db.createObjectStore(STORE_MANIFESTS, { keyPath: "id" });
  }
  if (!db.objectStoreNames.contains(STORE_LINEUP)) {
    db.createObjectStore(STORE_LINEUP, { keyPath: ["manifestId", "cacheKey"] });
  }
  if (!db.objectStoreNames.contains(STORE_MAP)) {
    db.createObjectStore(STORE_MAP, { keyPath: ["manifestId", "festivalId"] });
  }
  if (!db.objectStoreNames.contains(STORE_TRANSLATIONS)) {
    db.createObjectStore(STORE_TRANSLATIONS, { keyPath: ["manifestId", "lang"] });
  }
  if (!db.objectStoreNames.contains(STORE_GUIDE_INDEX)) {
    db.createObjectStore(STORE_GUIDE_INDEX, { keyPath: ["manifestId", "editionSlug", "lang"] });
  }
  if (!db.objectStoreNames.contains(STORE_GUIDE_ARTICLE)) {
    db.createObjectStore(STORE_GUIDE_ARTICLE, {
      keyPath: ["manifestId", "editionSlug", "lang", "articleSlug"],
    });
  }
  if (!db.objectStoreNames.contains(STORE_SHELL_REFS)) {
    db.createObjectStore(STORE_SHELL_REFS, { keyPath: ["manifestId", "url"] });
  }
}

/** Open (or reuse) the offline database. */
export function openOfflineDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("indexeddb_unavailable"));
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        upgradeOfflineDB(db);
      };
      openRequest(req).then(resolve).catch(reject);
    });
  }
  return dbPromise;
}

function getMeta(db: IDBDatabase, key: string): Promise<MetaRecord | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, "readonly");
    const store = tx.objectStore(STORE_META);
    const r = store.get(key);
    r.onsuccess = () => resolve(r.result as MetaRecord | undefined);
    r.onerror = () => reject(r.error);
  });
}

function putMeta(tx: IDBTransaction, key: string, value: string | number | null): void {
  tx.objectStore(STORE_META).put({ key, value } satisfies MetaRecord);
}

function getManifestInTx(tx: IDBTransaction, id: string): Promise<OfflineManifest | undefined> {
  return new Promise((resolve, reject) => {
    const r = tx.objectStore(STORE_MANIFESTS).get(id);
    r.onsuccess = () => resolve(r.result as OfflineManifest | undefined);
    r.onerror = () => reject(r.error);
  });
}

/** Return the currently active manifest, if any. */
export async function getActiveManifest(): Promise<OfflineManifest | null> {
  const db = await openOfflineDB();
  const activeMeta = await getMeta(db, META_ACTIVE);
  const id = activeMeta?.value;
  if (typeof id !== "string" || !id) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MANIFESTS, "readonly");
    const r = tx.objectStore(STORE_MANIFESTS).get(id);
    r.onsuccess = () => {
      const row = r.result as OfflineManifest | undefined;
      resolve(row && row.status === "active" ? row : null);
    };
    r.onerror = () => reject(r.error);
  });
}

/** Create a new staging manifest (does not activate). */
export async function createManifest(input: CreateManifestInput): Promise<OfflineManifest> {
  const db = await openOfflineDB();
  const previousActive = await getActiveManifest();
  const flags: OfflineContentFlags = { ...DEFAULT_FLAGS, ...input.contentFlags };
  const manifest: OfflineManifest = {
    id: uuid(),
    editionKey: input.editionKey,
    festivalId: input.festivalId,
    lang: input.lang ?? "both",
    formatVersion: 1,
    lineupRevision: input.lineupRevision ?? null,
    guideRevision: input.guideRevision ?? null,
    guideEtag: input.guideEtag ?? null,
    createdAt: Date.now(),
    activatedAt: null,
    status: "staging",
    byteEstimate: input.byteEstimate ?? 0,
    previousManifestId: previousActive?.id ?? null,
    contentFlags: flags,
  };

  const tx = db.transaction(STORE_MANIFESTS, "readwrite");
  tx.objectStore(STORE_MANIFESTS).put(manifest);
  await txComplete(tx);
  return manifest;
}

/**
 * Persist lineup, map, translations, and guide payloads for a staging manifest
 * in a single readwrite transaction.
 */
export async function saveSnapshotAtomic(manifestId: string, payload: SnapshotPayload): Promise<void> {
  const db = await openOfflineDB();
  const tx = db.transaction(
  [
    STORE_MANIFESTS,
    STORE_LINEUP,
    STORE_MAP,
    STORE_TRANSLATIONS,
    STORE_GUIDE_INDEX,
    STORE_GUIDE_ARTICLE,
    STORE_SHELL_REFS,
  ],
  "readwrite",
  );

  const manifest = assertStagingWritable(await getManifestInTx(tx, manifestId), manifestId);
  const now = Date.now();
  const flags = { ...manifest.contentFlags };

  const lineupStore = tx.objectStore(STORE_LINEUP);
  for (const entry of payload.lineupEntries) {
    lineupStore.put({
      manifestId,
      cacheKey: entry.cacheKey,
      festivalId: entry.festivalId,
      lineup: entry.lineup,
      fetchedAt: now,
    });
    flags.lineup = true;
  }

  if (payload.map) {
    tx.objectStore(STORE_MAP).put({
      manifestId,
      festivalId: payload.map.festivalId,
      transform: payload.map.transform,
      mapJson: payload.map.mapJson,
      fetchedAt: now,
      assetSlug: payload.map.assetSlug,
      baseNightUrl: payload.map.baseNightUrl,
      baseDayUrl: payload.map.baseDayUrl,
      revision: payload.map.revision,
    });
    flags.map = true;
  }

  if (payload.translations) {
    for (const t of payload.translations) {
      tx.objectStore(STORE_TRANSLATIONS).put({
        manifestId,
        lang: t.lang,
        strings: t.strings,
        fetchedAt: now,
      });
      flags.translations = true;
    }
  }

  if (payload.guideIndex) {
    for (const g of payload.guideIndex) {
      tx.objectStore(STORE_GUIDE_INDEX).put({
        manifestId,
        editionSlug: g.editionSlug,
        lang: g.lang,
        revision: g.revision,
        index: g.index,
        fetchedAt: now,
      });
      flags.guide = true;
    }
  }

  if (payload.guideArticles) {
    for (const a of payload.guideArticles) {
      tx.objectStore(STORE_GUIDE_ARTICLE).put({
        manifestId,
        editionSlug: a.editionSlug,
        lang: a.lang,
        articleSlug: a.articleSlug,
        revision: a.revision,
        article: a.article,
        fetchedAt: now,
      });
      flags.guide = true;
    }
  }

  if (payload.shellRefs) {
    for (const ref of payload.shellRefs) {
      tx.objectStore(STORE_SHELL_REFS).put({
        manifestId,
        url: ref.url,
        role: ref.role,
      });
      flags.shell = true;
    }
  }

  manifest.contentFlags = flags;
  tx.objectStore(STORE_MANIFESTS).put(manifest);
  await txComplete(tx);
}

/** Update the shell contentFlag on a staging manifest (after SW prime). */
export async function updateManifestShellFlag(manifestId: string, shell: boolean): Promise<void> {
  const db = await openOfflineDB();
  const tx = db.transaction(STORE_MANIFESTS, "readwrite");
  const manifest = await getManifestInTx(tx, manifestId);
  if (!manifest || manifest.status !== "staging") {
    await txComplete(tx);
    return;
  }
  manifest.contentFlags.shell = shell;
  tx.objectStore(STORE_MANIFESTS).put(manifest);
  await txComplete(tx);
}

/** Set the map content flag on a staging manifest.
 * Map static assets (images, transform.json) are part of the SW SHELL list,
 * so they are cached whenever shell priming succeeds. This flag reports that
 * honestly so the UI can show the map tab as available offline. */
export async function updateManifestMapFlag(manifestId: string, map: boolean): Promise<void> {
  const db = await openOfflineDB();
  const tx = db.transaction(STORE_MANIFESTS, "readwrite");
  const manifest = await getManifestInTx(tx, manifestId);
  if (!manifest || manifest.status !== "staging") {
    await txComplete(tx);
    return;
  }
  manifest.contentFlags.map = map;
  tx.objectStore(STORE_MANIFESTS).put(manifest);
  await txComplete(tx);
}

/** Mark a staging manifest as failed so purgeExpiredManifests can clean it up.
 * Prevents orphaned staging manifests from accumulating in IDB after prepare failures. */
export async function markManifestFailed(manifestId: string): Promise<void> {
  const db = await openOfflineDB();
  const tx = db.transaction(STORE_MANIFESTS, "readwrite");
  const m = await getManifestInTx(tx, manifestId);
  if (m && m.status === "staging") {
    m.status = "failed";
    tx.objectStore(STORE_MANIFESTS).put(m);
  }
  await txComplete(tx);
}

/** Promote a staging manifest to active and supersede the prior active manifest. */
export async function activateManifest(manifestId: string): Promise<OfflineManifest> {
  const db = await openOfflineDB();
  const tx = db.transaction([STORE_MANIFESTS, STORE_META], "readwrite");

  const next = await getManifestInTx(tx, manifestId);
  if (!next || next.status !== "staging") throw new Error("manifest_not_staging");

  const activeMeta = await new Promise<MetaRecord | undefined>((resolve, reject) => {
    const r = tx.objectStore(STORE_META).get(META_ACTIVE);
    r.onsuccess = () => resolve(r.result as MetaRecord | undefined);
    r.onerror = () => reject(r.error);
  });

  const prevId = typeof activeMeta?.value === "string" ? activeMeta.value : null;
  if (prevId && prevId !== manifestId) {
    const prev = await getManifestInTx(tx, prevId);
    if (prev && prev.status === "active") {
      prev.status = "superseded";
      tx.objectStore(STORE_MANIFESTS).put(prev);
    }
    putMeta(tx, META_PREVIOUS, prevId);
  }

  next.status = "active";
  next.activatedAt = Date.now();
  if (!next.previousManifestId && prevId) next.previousManifestId = prevId;
  tx.objectStore(STORE_MANIFESTS).put(next);
  putMeta(tx, META_ACTIVE, manifestId);

  await txComplete(tx);
  return next;
}

/** Revert active manifest to the previous one (atomic pointer swap). */
export async function rollbackManifest(): Promise<OfflineManifest | null> {
  const db = await openOfflineDB();
  const tx = db.transaction([STORE_MANIFESTS, STORE_META], "readwrite");

  const activeMeta = await new Promise<MetaRecord | undefined>((resolve, reject) => {
    const r = tx.objectStore(STORE_META).get(META_ACTIVE);
    r.onsuccess = () => resolve(r.result as MetaRecord | undefined);
    r.onerror = () => reject(r.error);
  });
  const prevMeta = await new Promise<MetaRecord | undefined>((resolve, reject) => {
    const r = tx.objectStore(STORE_META).get(META_PREVIOUS);
    r.onsuccess = () => resolve(r.result as MetaRecord | undefined);
    r.onerror = () => reject(r.error);
  });

  const currentId = typeof activeMeta?.value === "string" ? activeMeta.value : null;
  const previousId = typeof prevMeta?.value === "string" ? prevMeta.value : null;
  if (!currentId || !previousId) {
    await txComplete(tx);
    return null;
  }

  const current = await getManifestInTx(tx, currentId);
  const previous = await getManifestInTx(tx, previousId);
  if (!previous) throw new Error("previous_manifest_missing");

  if (current && current.status === "active") {
    current.status = "superseded";
    tx.objectStore(STORE_MANIFESTS).put(current);
  }

  previous.status = "active";
  previous.activatedAt = Date.now();
  tx.objectStore(STORE_MANIFESTS).put(previous);

  putMeta(tx, META_ACTIVE, previousId);
  putMeta(tx, META_PREVIOUS, currentId);

  await txComplete(tx);
  return previous;
}

/** Default expiry for superseded/failed manifests: 24 hours. */
const MANIFEST_EXPIRY_MS = 24 * 60 * 60 * 1000;

/**
 * Delete manifest rows and all associated cache entries for a given manifest ID.
 * Runs in a single readwrite transaction across all stores.
 */
async function deleteManifestData(db: IDBDatabase, manifestId: string): Promise<void> {
  const storeNames = [
    STORE_MANIFESTS, STORE_LINEUP, STORE_MAP,
    STORE_TRANSLATIONS, STORE_GUIDE_INDEX, STORE_GUIDE_ARTICLE, STORE_SHELL_REFS,
  ];
  const tx = db.transaction(storeNames, "readwrite");

  tx.objectStore(STORE_MANIFESTS).delete(manifestId);

  for (const storeName of storeNames.slice(1)) {
    const store = tx.objectStore(storeName);
    const req = store.openCursor();
    await new Promise<void>((resolve, reject) => {
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) { resolve(); return; }
        const key = cursor.key;
        const isMatch = Array.isArray(key) ? key[0] === manifestId : false;
        if (isMatch) cursor.delete();
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  }

  await txComplete(tx);
}

/**
 * Purge superseded and failed manifests older than `maxAgeMs` (default 24h).
 * Does NOT touch active or staging manifests. Safe to call on app start.
 */
export async function purgeExpiredManifests(maxAgeMs: number = MANIFEST_EXPIRY_MS): Promise<number> {
  const db = await openOfflineDB();
  const cutoff = Date.now() - maxAgeMs;
  let purgedCount = 0;

  const manifests = await new Promise<OfflineManifest[]>((resolve, reject) => {
    const tx = db.transaction(STORE_MANIFESTS, "readonly");
    const req = tx.objectStore(STORE_MANIFESTS).getAll();
    req.onsuccess = () => resolve(req.result as OfflineManifest[]);
    req.onerror = () => reject(req.error);
  });

  const toDelete = manifests.filter(
    (m) => (m.status === "superseded" || m.status === "failed") && m.createdAt < cutoff,
  );

  for (const m of toDelete) {
    await deleteManifestData(db, m.id);
    purgedCount++;
  }

  return purgedCount;
}

/**
 * Wipe all offline IDB data and optionally signal the service worker (coordinator).
 * Does not clear fp.store.v1 or admin token in localStorage.
 */
export async function clearAllOfflineData(): Promise<void> {
  // Close any open connection before deleting — prevents onblocked deadlock.
  if (dbPromise) {
    try { (await dbPromise).close(); } catch { /* best effort */ }
    dbPromise = null;
  }
  await new Promise<void>((resolve, reject) => {
    const del = indexedDB.deleteDatabase(OFFLINE_DB_NAME);
    del.onsuccess = () => resolve();
    del.onerror = () => reject(del.error ?? new Error("idb_delete_failed"));
    del.onblocked = () => reject(new Error("idb_delete_blocked"));
  }).catch(async () => {
    const db = await openOfflineDB();
    const names = Array.from(db.objectStoreNames);
    const tx = db.transaction(names, "readwrite");
    for (const name of names) tx.objectStore(name).clear();
    putMeta(tx, META_LAST_WIPE, Date.now());
    await txComplete(tx);
    db.close();
    dbPromise = null;
  });

  if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: "CLEAR_OFFLINE_CACHES" });
  }
}