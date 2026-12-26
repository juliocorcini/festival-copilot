/**
 * Offline IndexedDB types — public festival data only (no profile, plans, or admin).
 */
import type { LineupDto, MapTransformDoc } from "../data/types";

export const OFFLINE_DB_NAME = "festpilot-offline";
export const OFFLINE_DB_VERSION = 1;

export type OfflineLangScope = "en" | "pt" | "both";

export type ManifestStatus = "staging" | "active" | "superseded" | "failed";

export interface OfflineContentFlags {
  shell: boolean;
  lineup: boolean;
  map: boolean;
  translations: boolean;
  guide: boolean;
}

export interface OfflineManifest {
  id: string;
  editionKey: string;
  festivalId: string | null;
  lang: OfflineLangScope;
  formatVersion: 1;
  lineupRevision: number | null;
  guideRevision: number | null;
  /** Full ETag from guide catalog fetch (stored, never constructed). */
  guideEtag: string | null;
  createdAt: number;
  activatedAt: number | null;
  status: ManifestStatus;
  byteEstimate: number;
  previousManifestId: string | null;
  contentFlags: OfflineContentFlags;
}

export interface MetaRecord {
  key: string;
  value: string | number | null;
}

export interface LineupCacheRecord {
  manifestId: string;
  cacheKey: string;
  festivalId: string;
  lineup: LineupDto;
  fetchedAt: number;
}

export interface MapCacheRecord {
  manifestId: string;
  festivalId: string;
  transform: MapTransformDoc | null;
  mapJson: unknown;
  fetchedAt: number;
  assetSlug?: string;
  baseNightUrl?: string;
  baseDayUrl?: string;
  revision?: number;
}

/** Public UI strings copied at prepare time (not the full i18n module). */
export interface TranslationsCacheRecord {
  manifestId: string;
  lang: "en" | "pt";
  strings: Record<string, string>;
  fetchedAt: number;
}

export interface GuideIndexRecord {
  manifestId: string;
  editionSlug: string;
  lang: "en" | "pt";
  revision: number;
  index: unknown;
  fetchedAt: number;
}

export interface GuideArticleRecord {
  manifestId: string;
  editionSlug: string;
  lang: "en" | "pt";
  articleSlug: string;
  revision: number;
  article: unknown;
  fetchedAt: number;
}

export interface ShellRefRecord {
  manifestId: string;
  url: string;
  role: "shell" | "asset" | "map" | "chunk";
}

export interface SnapshotPayload {
  lineupEntries: Array<{
    cacheKey: string;
    festivalId: string;
    lineup: LineupDto;
  }>;
  map?: {
    festivalId: string;
    transform: MapTransformDoc | null;
    mapJson: unknown;
    assetSlug?: string;
    baseNightUrl?: string;
    baseDayUrl?: string;
    revision?: number;
  };
  translations?: Array<{
    lang: "en" | "pt";
    strings: Record<string, string>;
  }>;
  guideIndex?: Array<{
    editionSlug: string;
    lang: "en" | "pt";
    revision: number;
    index: unknown;
  }>;
  guideArticles?: Array<{
    editionSlug: string;
    lang: "en" | "pt";
    articleSlug: string;
    revision: number;
    article: unknown;
  }>;
  shellRefs?: Array<{ url: string; role: ShellRefRecord["role"] }>;
}

export interface CreateManifestInput {
  editionKey: string;
  festivalId: string | null;
  lang?: OfflineLangScope;
  lineupRevision?: number | null;
  guideRevision?: number | null;
  guideEtag?: string | null;
  contentFlags?: Partial<OfflineContentFlags>;
  byteEstimate?: number;
}

export const META_ACTIVE = "active_manifest_id";
export const META_PREVIOUS = "previous_manifest_id";
export const META_LAST_WIPE = "last_wipe_at";

export const STORE_META = "meta";
export const STORE_MANIFESTS = "manifests";
export const STORE_LINEUP = "lineup_cache";
export const STORE_MAP = "map_cache";
export const STORE_TRANSLATIONS = "translations_cache";
export const STORE_GUIDE_INDEX = "guide_index_cache";
export const STORE_GUIDE_ARTICLE = "guide_article_cache";
export const STORE_SHELL_REFS = "shell_refs";