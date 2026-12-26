/**
 * Template Renderer — dynamic dispatch to template components.
 * Candidate file: web/src/routes/guide/visuals/TemplateRenderer.tsx
 *
 * Routes template_type to the correct renderer component.
 * Legacy articles (template_type=NULL) never reach this component —
 * they use the existing VISUAL_SLUGS switch in GuideScreen.tsx.
 *
 * P1: compare, steps, checklist
 * P2: cards, tips, schedule, table
 * Custom: 4 diagram components (brazil-map, metro, cgh-rail, plugs)
 */
import type {
  TemplateType,
  ComparePayload,
  StepsPayload,
  ChecklistPayload,
  CardsPayload,
  TipsPayload,
  SchedulePayload,
  TablePayload,
  HighlightPayload,
  PhrasePayload,
  InfoPayload,
  PlannerPayload,
  WeatherPayload,
} from "../../../domain/guideTemplates";
import { CompareTemplate } from "./CompareTemplate";
import { StepsTemplate } from "./StepsTemplate";
import { ChecklistTemplate } from "./ChecklistTemplate";
import { CardsTemplate } from "./CardsTemplate";
import { TipsTemplate } from "./TipsTemplate";
import { ScheduleTemplate } from "./ScheduleTemplate";
import { TableTemplate } from "./TableTemplate";
import { HighlightTemplate } from "./HighlightTemplate";
import { PhraseTemplate } from "./PhraseTemplate";
import { InfoTemplate } from "./InfoTemplate";
import { PlannerTemplate } from "./PlannerTemplate";
import { WeatherTemplate } from "./WeatherTemplate";
import { BrazilSchematicMap } from "./BrazilSchematicMap";
import { MetroDiagram, type RouteType } from "./MetroDiagram";
import { CghRailDiagram } from "./CghRailDiagram";
import { PlugDiagram } from "./PlugDiagram";

interface Props {
  templateType: TemplateType;
  payload: unknown;
  lang: "en" | "pt";
  articleSlug: string;
}

export function TemplateRenderer({ templateType, payload, lang, articleSlug }: Props): JSX.Element | null {
  switch (templateType) {
    // P1
    case "compare":   return <CompareTemplate data={payload as ComparePayload} lang={lang} />;
    case "steps":     return <StepsTemplate data={payload as StepsPayload} lang={lang} />;
    case "checklist": return <ChecklistTemplate data={payload as ChecklistPayload} lang={lang} articleSlug={articleSlug} />;
    // P2
    case "cards":     return <CardsTemplate data={payload as CardsPayload} lang={lang} />;
    case "tips":      return <TipsTemplate data={payload as TipsPayload} lang={lang} />;
    case "schedule":  return <ScheduleTemplate data={payload as SchedulePayload} lang={lang} />;
    case "table":     return <TableTemplate data={payload as TablePayload} lang={lang} />;
    // P3
    case "highlight": return <HighlightTemplate data={payload as HighlightPayload} lang={lang} />;
    case "phrase":    return <PhraseTemplate data={payload as PhrasePayload} lang={lang} />;
    case "info":      return <InfoTemplate data={payload as InfoPayload} lang={lang} />;
    case "planner":   return <PlannerTemplate data={payload as PlannerPayload} lang={lang} />;
    case "weather":   return <WeatherTemplate data={payload as WeatherPayload} lang={lang} />;
    // Custom (code-only diagrams)
    case "custom":    return <CustomVisual articleSlug={articleSlug} lang={lang} />;
    // Fallback for unknown types
    default:          return <UnimplementedTemplate type={templateType} />;
  }
}

function CustomVisual({ articleSlug, lang }: { articleSlug: string; lang: "en" | "pt" }): JSX.Element | null {
  switch (articleSlug) {
    case "location":
      return <BrazilSchematicMap lang={lang} />;
    case "gru-paulista":
    case "luz-transfer":
      return <MetroDiagram route={articleSlug as RouteType} lang={lang} />;
    case "cgh-rail":
      return <CghRailDiagram lang={lang} />;
    case "plugs":
      return <PlugDiagram lang={lang} />;
    default:
      return null;
  }
}

function UnimplementedTemplate({ type }: { type: string }): JSX.Element {
  return (
    <div
      className="glass"
      style={{
        borderRadius: 10,
        padding: "16px 14px",
        textAlign: "center",
        color: "var(--muted)",
        borderLeft: "3px solid var(--border)",
      }}
    >
      <span className="ms" style={{ fontSize: 24, display: "block", marginBottom: 6 }}>construction</span>
      <span style={{ fontSize: 12 }}>Template "{type}" — coming soon</span>
    </div>
  );
}
