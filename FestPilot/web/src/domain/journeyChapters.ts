/**
 * Journey Mode — chapter definitions.
 *
 * Maps the 8 chronological journey chapters to existing guide categories.
 * Each chapter groups articles by travel stage, not by topic. The order
 * follows the real festival-goer timeline: plan → travel → arrive → experience → leave.
 *
 * Colors, icons, and illustration slots are defined here — Dave provides the
 * actual illustration assets; the slot names are stable API for asset integration.
 */

export interface JourneyChapter {
  /** Short ID for routing and DOM anchors (e.g. "prep", "dreamville"). */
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
  /** Guide category IDs that belong to this chapter. */
  categoryIds: string[];
  /**
   * Asset slot name for the chapter cover illustration.
   * Dave delivers assets matching these names to /assets/journey/.
   * Until assets arrive, the slot renders a gradient-only cover.
   */
  illustrationSlot: string;
  /** Guide phase ID this chapter primarily belongs to. */
  phaseId: string;
  /**
   * Whether this chapter can be collapsed in Essential mode
   * based on persona answers (e.g. beaches for hotel-only users).
   */
  collapsible: boolean;
  /**
   * Persona field that controls collapse. When the user answers
   * the matching question negatively, this chapter's secondary
   * articles are collapsed (never hidden — just folded with reason).
   */
  collapseField?: "accommodation" | "transport" | "otherCities" | "spPeriod";
  /** i18n key for the collapse reason shown to the user. */
  collapseReasonKey?: string;
}

/** The 8 canonical journey chapters in chronological order. */
export const JOURNEY_CHAPTERS: JourneyChapter[] = [
  {
    id: "prep",
    order: 1,
    titleKey: "journey.ch.prep.title",
    subtitleKey: "journey.ch.prep.subtitle",
    icon: "event_note",
    color: "#8B6914",
    colorEnd: "#D4A843",
    categoryIds: ["tickets", "phone-money-power", "weather-packing"],
    illustrationSlot: "ch-prep-luggage",
    phaseId: "antes",
    collapsible: false,
  },
  {
    id: "travel",
    order: 2,
    titleKey: "journey.ch.travel.title",
    subtitleKey: "journey.ch.travel.subtitle",
    icon: "flight",
    color: "#1B5E20",
    colorEnd: "#4CAF50",
    categoryIds: ["arrival-entry"],
    illustrationSlot: "ch-travel-airport",
    phaseId: "antes",
    collapsible: false,
  },
  {
    id: "saopaulo",
    order: 3,
    titleKey: "journey.ch.saopaulo.title",
    subtitleKey: "journey.ch.saopaulo.subtitle",
    icon: "location_city",
    color: "#B71C1C",
    colorEnd: "#EF5350",
    categoryIds: ["from-the-airport", "around-s-o-paulo"],
    illustrationSlot: "ch-saopaulo-city",
    phaseId: "viagem",
    collapsible: false,
  },
  {
    id: "stay",
    order: 4,
    titleKey: "journey.ch.stay.title",
    subtitleKey: "journey.ch.stay.subtitle",
    icon: "hotel",
    color: "#4A148C",
    colorEnd: "#9C27B0",
    categoryIds: ["stays-shuttles"],
    illustrationSlot: "ch-stay-accommodation",
    phaseId: "viagem",
    collapsible: false,
    collapseField: "accommodation",
    collapseReasonKey: "journey.collapse.accommodation",
  },
  {
    id: "dreamville",
    order: 5,
    titleKey: "journey.ch.dreamville.title",
    subtitleKey: "journey.ch.dreamville.subtitle",
    icon: "camping",
    color: "#E65100",
    colorEnd: "#FF9800",
    categoryIds: ["dreamville"],
    illustrationSlot: "ch-dreamville-camping",
    phaseId: "durante",
    collapsible: true,
    collapseField: "accommodation",
    collapseReasonKey: "journey.collapse.dreamville",
  },
  {
    id: "festival",
    order: 6,
    titleKey: "journey.ch.festival.title",
    subtitleKey: "journey.ch.festival.subtitle",
    icon: "celebration",
    color: "#F57F17",
    colorEnd: "#FFD54F",
    categoryIds: ["gates-lockers-pearls", "music-friends"],
    illustrationSlot: "ch-festival-stage",
    phaseId: "durante",
    collapsible: false,
  },
  {
    id: "explore",
    order: 7,
    titleKey: "journey.ch.explore.title",
    subtitleKey: "journey.ch.explore.subtitle",
    icon: "explore",
    color: "#00695C",
    colorEnd: "#26A69A",
    categoryIds: ["s-o-paulo-food", "parties-meetups", "beaches-extra-days"],
    illustrationSlot: "ch-explore-city",
    phaseId: "explorar",
    collapsible: true,
    collapseField: "otherCities",
    collapseReasonKey: "journey.collapse.otherCities",
  },
  {
    id: "exit",
    order: 8,
    titleKey: "journey.ch.exit.title",
    subtitleKey: "journey.ch.exit.subtitle",
    icon: "luggage",
    color: "#37474F",
    colorEnd: "#78909C",
    categoryIds: [],
    illustrationSlot: "ch-exit-departure",
    phaseId: "antes",
    collapsible: false,
  },
];

/** Look up a chapter by its ID. */
export function chapterById(id: string): JourneyChapter | undefined {
  return JOURNEY_CHAPTERS.find((ch) => ch.id === id);
}

/** Find which chapter a category belongs to. */
export function chapterForCategory(categoryId: string): JourneyChapter | undefined {
  return JOURNEY_CHAPTERS.find((ch) => ch.categoryIds.includes(categoryId));
}

/**
 * Asset manifest — dimensions and names for Dave's illustration pack.
 * Each slot expects a WebP/PNG at 2x resolution (780×520 CSS px → 1560×1040 actual).
 * Assets go in /public/assets/journey/ and are referenced by slot name.
 */
export const ASSET_MANIFEST = JOURNEY_CHAPTERS.map((ch) => ({
  slot: ch.illustrationSlot,
  chapterId: ch.id,
  chapterTitle: ch.titleKey,
  format: "webp" as const,
  cssWidth: 390,
  cssHeight: 260,
  actualWidth: 780,
  actualHeight: 520,
  description: `Cover illustration for chapter "${ch.id}" — ${ch.illustrationSlot}`,
}));
