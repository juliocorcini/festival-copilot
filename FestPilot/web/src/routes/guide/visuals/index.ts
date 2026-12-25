/**
 * Visual component registry for guide articles.
 *
 * Maps article slugs to their visual components. The GuideArticleView
 * renders these BELOW the article summary and BEFORE the text blocks,
 * providing the interactive/visual experience from the PDF reference.
 */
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
export type { RouteType } from "./MetroDiagram";

/** Slugs that have dedicated visual components. */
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
]);
