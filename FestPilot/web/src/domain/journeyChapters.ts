/**
 * Journey Mode — chapter definitions (v2, slug-based).
 *
 * Maps the 8 chronological journey chapters to real article slugs from the
 * editorial handoff (JORNADA-NARRATIVE-HANDOFF.md). This approach is more
 * reliable than categoryIds because the DB category taxonomy may diverge
 * from the journey narrative ordering.
 *
 * Colors, icons, and illustration slots are defined here — Dave delivers
 * the actual illustration assets; the slot names are the stable API.
 *
 * RULE: Every published article MUST appear in exactly one chapter.
 *       If an article isn't listed, it falls into a catch-all.
 *       Draft articles (6) are NEVER shown in the journey.
 */

export interface JourneyChapter {
  /** Short ID for routing and DOM anchors. */
  id: string;
  /** Display order (1-based). */
  order: number;
  /** i18n key for the chapter title. */
  titleKey: string;
  /** i18n key for the chapter subtitle/intro line. */
  subtitleKey: string;
  /** Material Symbol icon name. */
  icon: string;
  /** Gradient start color for the chapter cover. */
  color: string;
  /** Gradient end color (lighter/warmer). */
  colorEnd: string;
  /**
   * Article slugs that belong to this chapter, in narrative order.
   * This is the PRIMARY assignment — overrides categoryIds.
   */
  slugs: string[];
  /**
   * Fallback: guide category IDs that also map to this chapter.
   * Used for articles not in any chapter's slugs list (catch-all).
   */
  categoryIds: string[];
  /**
   * Asset slot name for the chapter cover illustration.
   * Dave delivers assets matching these names to /assets/journey/.
   */
  illustrationSlot: string;
  /** Guide phase ID this chapter primarily belongs to. */
  phaseId: string;
  /**
   * Whether this chapter can be collapsed in Essential mode
   * based on persona answers.
   */
  collapsible: boolean;
  /**
   * Persona field that controls collapse.
   */
  collapseField?: "accommodation" | "transport" | "otherCities" | "spPeriod";
  /** i18n key for the collapse reason shown to the user. */
  collapseReasonKey?: string;
  /** Contextual image assets for sub-sections within this chapter. */
  contextualAssets?: string[];
}

/** The 8 canonical journey chapters — slug-based, from editorial handoff. */
export const JOURNEY_CHAPTERS: JourneyChapter[] = [
  {
    id: "documents",
    order: 1,
    titleKey: "journey.ch.documents.title",
    subtitleKey: "journey.ch.documents.subtitle",
    icon: "badge",
    color: "#8B6914",
    colorEnd: "#D4A843",
    slugs: ["visa", "passes", "last-entry", "personalize", "social"],
    categoryIds: ["tickets"],
    illustrationSlot: "ch-prep-luggage",
    phaseId: "antes",
    collapsible: false,
    contextualAssets: ["tickets-bracelet"],
  },
  {
    id: "preparation",
    order: 2,
    titleKey: "journey.ch.preparation.title",
    subtitleKey: "journey.ch.preparation.subtitle",
    icon: "backpack",
    color: "#5D4037",
    colorEnd: "#8D6E63",
    slugs: ["weather", "temperatures", "packing", "esim", "cards", "atm", "plugs", "offline"],
    categoryIds: ["phone-money-power", "weather-packing"],
    illustrationSlot: "ch-travel-airport",
    phaseId: "antes",
    collapsible: false,
  },
  {
    id: "transport",
    order: 3,
    titleKey: "journey.ch.transport.title",
    subtitleKey: "journey.ch.transport.subtitle",
    icon: "flight",
    color: "#1B5E20",
    colorEnd: "#4CAF50",
    slugs: ["location", "airport", "gru-paulista", "luz-transfer", "cgh-rail", "vcp", "metro-app", "luz-safety", "shuttle", "car"],
    categoryIds: ["from-the-airport", "arrival-entry"],
    illustrationSlot: "ch-saopaulo-city",
    phaseId: "viagem",
    collapsible: false,
    contextualAssets: ["transportation-rail", "shuttle-coach"],
  },
  {
    id: "stay",
    order: 4,
    titleKey: "journey.ch.stay.title",
    subtitleKey: "journey.ch.stay.subtitle",
    icon: "hotel",
    color: "#4A148C",
    colorEnd: "#9C27B0",
    slugs: ["stay", "hotel-area", "tent-package", "camp-arrival", "pitch"],
    categoryIds: ["stays-shuttles"],
    illustrationSlot: "ch-stay-accommodation",
    phaseId: "viagem",
    collapsible: true,
    collapseField: "accommodation",
    collapseReasonKey: "journey.collapse.accommodation",
  },
  {
    id: "dreamville",
    order: 5,
    titleKey: "journey.ch.dreamville.title",
    subtitleKey: "journey.ch.dreamville.subtitle",
    icon: "landscape",
    color: "#E65100",
    colorEnd: "#FF9800",
    slugs: ["gathering", "comfort", "rest"],
    categoryIds: ["dreamville"],
    illustrationSlot: "ch-dreamville-camping",
    phaseId: "durante",
    collapsible: true,
    collapseField: "accommodation",
    collapseReasonKey: "journey.collapse.dreamville",
    contextualAssets: ["gathering-night"],
  },
  {
    id: "festival",
    order: 6,
    titleKey: "journey.ch.festival.title",
    subtitleKey: "journey.ch.festival.subtitle",
    icon: "celebration",
    color: "#F57F17",
    colorEnd: "#FFD54F",
    slugs: ["allowed", "tabs", "pearls", "meals", "meetup", "help"],
    categoryIds: ["gates-lockers-pearls", "music-friends"],
    illustrationSlot: "ch-festival-stage",
    phaseId: "durante",
    collapsible: false,
  },
  {
    id: "saopaulo",
    order: 7,
    titleKey: "journey.ch.saopaulo.title",
    subtitleKey: "journey.ch.saopaulo.subtitle",
    icon: "location_city",
    color: "#B71C1C",
    colorEnd: "#EF5350",
    slugs: ["sao-paulo", "food", "dining", "phrases", "shopping"],
    categoryIds: ["s-o-paulo-food"],
    illustrationSlot: "ch-explore-city",
    phaseId: "explorar",
    collapsible: true,
    collapseField: "spPeriod",
    collapseReasonKey: "journey.collapse.spPeriod",
  },
  {
    id: "beyond",
    order: 8,
    titleKey: "journey.ch.beyond.title",
    subtitleKey: "journey.ch.beyond.subtitle",
    icon: "beach_access",
    color: "#00695C",
    colorEnd: "#26A69A",
    slugs: ["preparty", "clubs", "laroc", "day-one", "day-two", "beach", "floripa", "northeast", "rio"],
    categoryIds: ["parties-meetups", "beaches-extra-days"],
    illustrationSlot: "ch-exit-departure",
    phaseId: "explorar",
    collapsible: true,
    collapseField: "otherCities",
    collapseReasonKey: "journey.collapse.otherCities",
  },
];

/** Set of all article slugs explicitly assigned to a chapter. */
export const ASSIGNED_SLUGS: ReadonlySet<string> = new Set(
  JOURNEY_CHAPTERS.flatMap((ch) => ch.slugs),
);

/** Look up a chapter by its ID. */
export function chapterById(id: string): JourneyChapter | undefined {
  return JOURNEY_CHAPTERS.find((ch) => ch.id === id);
}

/** Find which chapter an article slug belongs to (by slug list). */
export function chapterForSlug(slug: string): JourneyChapter | undefined {
  return JOURNEY_CHAPTERS.find((ch) => ch.slugs.includes(slug));
}

/** Find which chapter a category belongs to (fallback for unassigned articles). */
export function chapterForCategory(categoryId: string): JourneyChapter | undefined {
  return JOURNEY_CHAPTERS.find((ch) => ch.categoryIds.includes(categoryId));
}

/** Safety-critical slugs that MUST be visible regardless of profile/collapse. */
export const SAFETY_SLUGS: ReadonlySet<string> = new Set([
  "help",        // SOS numbers 192/190/193
  "luz-safety",  // station safety
  "allowed",     // gate entry rules
  "last-entry",  // entry times
]);

/** Entry requirement slugs — always visible, cannot be "completed". */
export const ENTRY_REQUIREMENT_SLUGS: ReadonlySet<string> = new Set([
  "passes", "visa", "personalize", "esim", "cards",
]);

/**
 * Asset manifest — dimensions and names for Dave's illustration pack.
 */
export const ASSET_MANIFEST = JOURNEY_CHAPTERS.map((ch) => ({
  slot: ch.illustrationSlot,
  chapterId: ch.id,
  chapterTitle: ch.titleKey,
  format: "webp" as const,
  cssWidth: 390,
  cssHeight: 260,
  actualWidth: 1280,
  actualHeight: 853,
  description: `Cover illustration for chapter "${ch.id}" — ${ch.illustrationSlot}`,
}));
