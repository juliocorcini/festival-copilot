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

/** Slugs that have dedicated visual components — 26/26 articles. */
export const VISUAL_SLUGS = new Set([
  "temperatures",
  "location",
  "gru-paulista",
  "luz-transfer",
  "phrases",
  "packing",
  "plugs",
  "offline",
  "weather",
  "cards",
  "social",
  "personalize",
  "metro-app",
  "luz-safety",
  "comfort",
  "last-entry",
  "visa",
  "passes",
  "esim",
  "atm",
  "hotel-area",
  "car",
  "sao-paulo",
  "tent-package",
  "pitch",
  "gathering",
]);
