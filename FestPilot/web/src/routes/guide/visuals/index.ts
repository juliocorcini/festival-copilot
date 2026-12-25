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
export type { RouteType } from "./MetroDiagram";

/** Slugs that have dedicated visual components. */
export const VISUAL_SLUGS = new Set([
  "temperatures",
  "location",
  "gru-paulista",
  "luz-transfer",
]);
