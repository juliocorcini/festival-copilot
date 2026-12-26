/**
 * Guide catalog types (Step 04/05 — LEIA).
 *
 * Mirrors the public API shape returned by GET /api/guides/:editionSlug.
 */

export interface GuideCatalog {
  edition: string;
  revision: number;
  categories: GuideCategory[];
  articles: GuideArticle[];
  sources: Record<string, { url: string }>;
}

export interface GuideCategory {
  id: string;
  name: { en: string; pt: string };
}

export interface GuideArticle {
  slug: string;
  categoryId: string;
  title: { en: string; pt: string };
  summary: { en: string; pt: string };
  keywords: string;
  related: string | null;
  next: string | null;
  actionId: string;
  sourcePage: number;
  aliases: string[];
  blocks: GuideBlock[];
  callout: { title: { en: string; pt: string }; text: { en: string; pt: string } } | null;
  pageContent: { en: string[]; pt: string[] } | null;
  sourceIds: string[];
  templateType?: string | null;
  templatePayload?: string | null;
}

export interface GuideBlock {
  heading?: { en: string; pt: string };
  text: { en: string; pt: string };
}

/** Allowed CTA action types mapped from the editorial data. */
export type GuideActionId =
  | "check" | "choice" | "ride" | "route"
  | "offline" | "weather" | "budget"
  | "music" | "squad" | "map"
  | "source" | "phrases" | "help";

/** Resolved action: what happens when the user taps the primary CTA. */
export interface GuideAction {
  id: GuideActionId;
  icon: string;
  labelKey: string;
}

/** Map action IDs to icons and i18n label keys. */
export const ACTION_REGISTRY: Record<GuideActionId, { icon: string; labelKey: string }> = {
  check:   { icon: "check_circle",    labelKey: "guide.action.check" },
  choice:  { icon: "compare",         labelKey: "guide.action.choice" },
  ride:    { icon: "directions_bus",   labelKey: "guide.action.ride" },
  route:   { icon: "route",           labelKey: "guide.action.route" },
  offline: { icon: "download",        labelKey: "guide.action.offline" },
  weather: { icon: "thermostat",      labelKey: "guide.action.weather" },
  budget:  { icon: "payments",        labelKey: "guide.action.budget" },
  music:   { icon: "music_note",      labelKey: "guide.action.music" },
  squad:   { icon: "group",           labelKey: "guide.action.squad" },
  map:     { icon: "map",             labelKey: "guide.action.map" },
  source:  { icon: "open_in_new",     labelKey: "guide.action.source" },
  phrases: { icon: "translate",       labelKey: "guide.action.phrases" },
  help:    { icon: "emergency",       labelKey: "guide.action.help" },
};
