/**
 * Visual component registry for guide articles.
 *
 * Maps article slugs to their visual components. The GuideArticleView
 * renders these BELOW the article summary and BEFORE the text blocks,
 * providing the interactive/visual experience from the PDF reference.
 */

// Wave 1 (original 11)
export { TemperatureTable } from "./TemperatureTable";
export { BrazilSchematicMap } from "./BrazilSchematicMap";
export { MetroDiagram } from "./MetroDiagram";
export { PhraseCards } from "./PhraseCards";
export { PackingChecklist } from "./PackingChecklist";
export { PlugDiagram } from "./PlugDiagram";
export { OfflineChecklist } from "./OfflineChecklist";
export { WeatherOverview } from "./WeatherOverview";
export { PaymentMethods } from "./PaymentMethods";
export { TicketCompare } from "./TicketCompare";
export { StepGuide } from "./StepGuide";
export { SafetyTips } from "./SafetyTips";
export { ComfortCompare } from "./ComfortCompare";

// Wave 2 (remaining 11 — full coverage)
export { EntryTimes } from "./EntryTimes";
export { VisaCheck } from "./VisaCheck";
export { PassCompare } from "./PassCompare";
export { EsimSetup } from "./EsimSetup";
export { AtmGuide } from "./AtmGuide";
export { TransportCompare } from "./TransportCompare";
export { AreaCompare } from "./AreaCompare";
export { TentCompare } from "./TentCompare";
export { CampingTips } from "./CampingTips";
export { NeighborhoodCards } from "./NeighborhoodCards";
export { GatheringHighlight } from "./GatheringHighlight";

export type { RouteType } from "./MetroDiagram";

// Wave 3 — QA-SW: Explore + SP visuals (13 articles, 12 components)
export { BeachCompare } from "./BeachCompare";
export { RioCompare } from "./RioCompare";
export { FloripaPlanner } from "./FloripaPlanner";
export { NortheastDestinations } from "./NortheastDestinations";
export { ClubCards } from "./ClubCards";
export { LarocHighlight } from "./LarocHighlight";
export { MeetupCards } from "./MeetupCards";
export { BarTabGuide } from "./BarTabGuide";
export { DayItinerary } from "./DayItinerary";
export { RestaurantCards } from "./RestaurantCards";
export { FoodCards } from "./FoodCards";
export { ShoppingCards } from "./ShoppingCards";

// Wave 4 — QA-A: Transit + camping + services (11 articles)
export { AirportCompare } from "./AirportCompare";
export { CghRailDiagram } from "./CghRailDiagram";
export { ShuttleCompare } from "./ShuttleCompare";
export { StayCompare } from "./StayCompare";
export { DistanceCompare } from "./DistanceCompare";
export { ArrivalTimeline } from "./ArrivalTimeline";
export { GateChecklist } from "./GateChecklist";
export { MealOptions } from "./MealOptions";
export { PearlsSteps } from "./PearlsSteps";
export { MeetupPlan } from "./MeetupPlan";
export { EmergencyCards } from "./EmergencyCards";

/**
 * All legacy visual components were created for Tomorrowland Brasil editions.
 * They must NOT render for other festivals that happen to share an article slug.
 * The edition slug follows "tomorrowland-brasil-YYYY" (annual re-editions).
 */
const LEGACY_VISUAL_EDITION_PREFIX = "tomorrowland-brasil";

/** Check whether an edition slug belongs to the BR legacy visual set. */
export function isLegacyVisualEdition(editionSlug: string): boolean {
  return editionSlug.startsWith(LEGACY_VISUAL_EDITION_PREFIX);
}

/** Slugs that have dedicated visual components — 50/52 articles. */
export const VISUAL_SLUGS = new Set([
  // Wave 1-2 (original 26)
  "temperatures", "location", "gru-paulista", "luz-transfer", "phrases",
  "packing", "plugs", "offline", "weather", "cards", "social", "personalize",
  "metro-app", "luz-safety", "comfort", "last-entry", "visa", "passes",
  "esim", "atm", "hotel-area", "car", "sao-paulo", "tent-package", "pitch", "gathering",
  // Wave 3 — QA-SW (13 articles)
  "beach", "rio", "floripa", "northeast", "clubs", "laroc", "preparty", "tabs",
  "day-one", "day-two", "dining", "food", "shopping",
  // Wave 4 — QA-A (11 articles)
  "airport", "cgh-rail", "shuttle", "stay", "vcp", "camp-arrival",
  "allowed", "meals", "pearls", "meetup", "help",
]);
