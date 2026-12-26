/**
 * Guide Template System — Domain types, registry, and validation.
 *
 * Candidate file: web/src/domain/guideTemplates.ts
 *
 * P1: compare, steps, checklist  — FULL validation
 * P2: cards, tips, schedule, table — FULL validation
 * P3: highlight, phrase, info, planner, weather — stub (structure check only)
 */

// ═══════════════════════════════════════════════════════════════
// Template Types
// ═══════════════════════════════════════════════════════════════

export type TemplateType =
  | "compare" | "steps" | "checklist"
  | "cards" | "tips" | "schedule" | "table"
  | "highlight" | "phrase" | "info" | "planner"
  | "weather" | "custom";

export const TEMPLATE_TYPES: readonly TemplateType[] = [
  "compare", "steps", "checklist", "cards", "tips", "schedule",
  "table", "highlight", "phrase", "info", "planner", "weather", "custom",
] as const;

export interface BilingualText { en: string; pt: string }

// ═══════════════════════════════════════════════════════════════
// P1 Payload Schemas
// ═══════════════════════════════════════════════════════════════

export interface ComparePayload {
  options: CompareOption[];
  chips?: CompareChip[];
  note?: BilingualText;
}
export interface CompareOption {
  name: BilingualText;
  icon: string;
  color?: string;
  headline?: BilingualText;
  subtitle?: BilingualText;
  features: CompareFeature[];
}
export interface CompareFeature {
  text: BilingualText;
  included: boolean;
  accent?: boolean;
}
export interface CompareChip { icon: string; text: BilingualText }

export interface StepsPayload { steps: StepItem[] }
export interface StepItem {
  icon: string;
  heading: BilingualText;
  text: BilingualText;
}

export interface ChecklistPayload {
  storageKey: string;
  categories: ChecklistCategory[];
}
export interface ChecklistCategory {
  heading: BilingualText;
  icon: string;
  items: BilingualText[];
}

// ═══════════════════════════════════════════════════════════════
// P2 Payload Schemas
// ═══════════════════════════════════════════════════════════════

export interface CardItem {
  icon: string;
  color?: string;
  heading: BilingualText;
  text: BilingualText;
  metric?: string;
  link?: string;
}
export interface CardsPayload {
  layout?: "grid" | "list";
  cards: CardItem[];
  footnote?: BilingualText;
}

export interface TipItem {
  icon: string;
  heading: BilingualText;
  text: BilingualText;
  level: "high" | "medium" | "low";
}
export interface TipsPayload {
  tips: TipItem[];
}

export interface ScheduleEntry {
  label: BilingualText;
  date?: string;
  time?: string;
  endTime?: string;
  highlight?: boolean;
  description?: BilingualText;
  icon?: string;
}
export interface SchedulePayload {
  entries: ScheduleEntry[];
  footnote?: BilingualText;
}

export interface TableColumn {
  key: string;
  header: BilingualText;
  type: "text" | "number" | "boolean" | "icon";
  align?: "left" | "center" | "right";
}
export interface TablePayload {
  columns: TableColumn[];
  rows: Record<string, string | number | boolean>[];
  caption?: BilingualText;
}

// ═══════════════════════════════════════════════════════════════
// P3 Payload Schemas (stubs)
// ═══════════════════════════════════════════════════════════════

export interface HighlightPayload { name: BilingualText; icon: string; description: BilingualText; features: BilingualText[]; link?: string }
export interface PhrasePayload { phrases: { local: string; translation: BilingualText; pronunciation?: string }[] }
export interface InfoPayload { blocks: { icon: string; heading: BilingualText; text: BilingualText }[] }
export interface PlannerPayload { destinations: { name: BilingualText; description: BilingualText; icon: string; tags?: string[] }[] }
export interface WeatherPayload { months: { month: BilingualText; tempHigh: number; tempLow: number; rain: number; icon: string }[] }

// ═══════════════════════════════════════════════════════════════
// Template Registry
// ═══════════════════════════════════════════════════════════════

export interface TemplateRegistryEntry {
  type: TemplateType;
  label: BilingualText;
  icon: string;
  version: number;
  minItems: number;
  maxItems: number;
  editorReady: boolean;
}

export const TEMPLATE_REGISTRY: Record<TemplateType, TemplateRegistryEntry> = {
  compare:   { type: "compare",   label: { en: "Side-by-side comparison", pt: "Comparação lado a lado" }, icon: "compare", version: 1, minItems: 2, maxItems: 4, editorReady: true },
  steps:     { type: "steps",     label: { en: "Step-by-step guide", pt: "Guia passo a passo" }, icon: "format_list_numbered", version: 1, minItems: 2, maxItems: 10, editorReady: true },
  checklist: { type: "checklist", label: { en: "Interactive checklist", pt: "Checklist interativo" }, icon: "checklist", version: 1, minItems: 1, maxItems: 8, editorReady: true },
  cards:     { type: "cards",     label: { en: "Info cards", pt: "Cartões informativos" }, icon: "grid_view", version: 1, minItems: 1, maxItems: 20, editorReady: true },
  tips:      { type: "tips",      label: { en: "Priority tips", pt: "Dicas com prioridade" }, icon: "tips_and_updates", version: 1, minItems: 1, maxItems: 10, editorReady: true },
  schedule:  { type: "schedule",  label: { en: "Schedule / timeline", pt: "Agenda / cronograma" }, icon: "schedule", version: 1, minItems: 1, maxItems: 15, editorReady: true },
  table:     { type: "table",     label: { en: "Data table", pt: "Tabela de dados" }, icon: "table_chart", version: 1, minItems: 1, maxItems: 50, editorReady: true },
  highlight: { type: "highlight", label: { en: "Featured venue", pt: "Local destaque" }, icon: "star", version: 1, minItems: 1, maxItems: 1, editorReady: true },
  phrase:    { type: "phrase",    label: { en: "Language cards", pt: "Cartões de idioma" }, icon: "translate", version: 1, minItems: 1, maxItems: 30, editorReady: true },
  info:      { type: "info",      label: { en: "Info blocks", pt: "Blocos informativos" }, icon: "info", version: 1, minItems: 1, maxItems: 10, editorReady: true },
  planner:   { type: "planner",   label: { en: "Trip planner", pt: "Planejador de viagem" }, icon: "map", version: 1, minItems: 1, maxItems: 10, editorReady: true },
  weather:   { type: "weather",   label: { en: "Weather overview", pt: "Visão do clima" }, icon: "cloud", version: 1, minItems: 1, maxItems: 12, editorReady: true },
  custom:    { type: "custom",    label: { en: "Custom (code-only)", pt: "Personalizado (código)" }, icon: "code", version: 1, minItems: 0, maxItems: 0, editorReady: false },
};

// ═══════════════════════════════════════════════════════════════
// Validation
// ═══════════════════════════════════════════════════════════════

export interface ValidationResult { ok: boolean; errors: string[] }

function isBilingual(v: unknown): v is BilingualText {
  return typeof v === "object" && v !== null && typeof (v as BilingualText).en === "string" && typeof (v as BilingualText).pt === "string";
}

function requireBilingual(obj: unknown, field: string, errors: string[]): void {
  if (!isBilingual(obj)) errors.push(`${field} must have both 'en' and 'pt' strings`);
}

function requireIcon(value: unknown, field: string, errors: string[]): void {
  if (typeof value !== "string" || value.length === 0) errors.push(`${field} is required`);
}

export function validateTemplatePayload(templateType: string, payloadJson: string): ValidationResult {
  if (!TEMPLATE_TYPES.includes(templateType as TemplateType)) {
    return { ok: false, errors: [`Unknown template type: ${templateType}`] };
  }
  let parsed: unknown;
  try { parsed = JSON.parse(payloadJson); } catch { return { ok: false, errors: ["Invalid JSON in template_payload"] }; }
  if (typeof parsed !== "object" || parsed === null) return { ok: false, errors: ["Payload must be a JSON object"] };

  const errors: string[] = [];
  const registry = TEMPLATE_REGISTRY[templateType as TemplateType];

  switch (templateType) {
    // P1
    case "compare":   validateCompare(parsed as Partial<ComparePayload>, registry, errors); break;
    case "steps":     validateSteps(parsed as Partial<StepsPayload>, registry, errors); break;
    case "checklist": validateChecklist(parsed as Partial<ChecklistPayload>, registry, errors); break;
    // P2
    case "cards":     validateCards(parsed as Partial<CardsPayload>, registry, errors); break;
    case "tips":      validateTips(parsed as Partial<TipsPayload>, registry, errors); break;
    case "schedule":  validateSchedule(parsed as Partial<SchedulePayload>, registry, errors); break;
    case "table":     validateTable(parsed as Partial<TablePayload>, registry, errors); break;
    // P3
    case "highlight": validateHighlight(parsed as Partial<HighlightPayload>, errors); break;
    case "phrase":    validatePhrase(parsed as Partial<PhrasePayload>, registry, errors); break;
    case "info":      validateInfo(parsed as Partial<InfoPayload>, registry, errors); break;
    case "planner":   validatePlanner(parsed as Partial<PlannerPayload>, registry, errors); break;
    case "weather":   validateWeather(parsed as Partial<WeatherPayload>, registry, errors); break;
    // Custom: no payload validation
    case "custom": break;
    default: break;
  }
  return { ok: errors.length === 0, errors };
}

// ───── P1 validators ─────

function validateCompare(data: Partial<ComparePayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.options)) { errors.push("compare.options must be an array"); return; }
  if (data.options.length < reg.minItems) errors.push(`compare needs at least ${reg.minItems} options`);
  if (data.options.length > reg.maxItems) errors.push(`compare supports max ${reg.maxItems} options`);
  for (let i = 0; i < data.options.length; i++) {
    const opt = data.options[i]; if (!opt) continue;
    requireBilingual(opt.name, `options[${i}].name`, errors);
    requireIcon(opt.icon, `options[${i}].icon`, errors);
    if (!Array.isArray(opt.features)) { errors.push(`options[${i}].features must be an array`); } else {
      for (let j = 0; j < opt.features.length; j++) {
        const feat = opt.features[j]; if (!feat) continue;
        requireBilingual(feat.text, `options[${i}].features[${j}].text`, errors);
        if (typeof feat.included !== "boolean") errors.push(`options[${i}].features[${j}].included must be boolean`);
      }
    }
  }
  if (data.note !== undefined) requireBilingual(data.note, "note", errors);
  if (data.chips) {
    if (!Array.isArray(data.chips)) { errors.push("chips must be an array"); } else {
      for (let i = 0; i < data.chips.length; i++) { const chip = data.chips[i]; if (chip) requireBilingual(chip.text, `chips[${i}].text`, errors); }
    }
  }
}

function validateSteps(data: Partial<StepsPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.steps)) { errors.push("steps.steps must be an array"); return; }
  if (data.steps.length < reg.minItems) errors.push(`steps needs at least ${reg.minItems} items`);
  if (data.steps.length > reg.maxItems) errors.push(`steps supports max ${reg.maxItems} items`);
  for (let i = 0; i < data.steps.length; i++) {
    const step = data.steps[i]; if (!step) continue;
    requireIcon(step.icon, `steps[${i}].icon`, errors);
    requireBilingual(step.heading, `steps[${i}].heading`, errors);
    requireBilingual(step.text, `steps[${i}].text`, errors);
  }
}

function validateChecklist(data: Partial<ChecklistPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (typeof data.storageKey !== "string" || data.storageKey.length === 0) errors.push("checklist.storageKey is required (non-empty string)");
  if (typeof data.storageKey === "string" && data.storageKey.length > 0 && !/^[a-z0-9-]+$/.test(data.storageKey)) errors.push("checklist.storageKey must be lowercase alphanumeric with hyphens");
  if (!Array.isArray(data.categories)) { errors.push("checklist.categories must be an array"); return; }
  if (data.categories.length < reg.minItems) errors.push(`checklist needs at least ${reg.minItems} category`);
  if (data.categories.length > reg.maxItems) errors.push(`checklist supports max ${reg.maxItems} categories`);
  for (let i = 0; i < data.categories.length; i++) {
    const cat = data.categories[i]; if (!cat) continue;
    requireBilingual(cat.heading, `categories[${i}].heading`, errors);
    requireIcon(cat.icon, `categories[${i}].icon`, errors);
    if (!Array.isArray(cat.items) || cat.items.length === 0) errors.push(`categories[${i}].items must be a non-empty array`);
    else { for (let j = 0; j < cat.items.length; j++) requireBilingual(cat.items[j], `categories[${i}].items[${j}]`, errors); }
  }
}

// ───── P2 validators ─────

const VALID_TIP_LEVELS = new Set(["high", "medium", "low"]);
const VALID_COL_TYPES = new Set(["text", "number", "boolean", "icon"]);
const VALID_LAYOUTS = new Set(["grid", "list"]);

function validateCards(data: Partial<CardsPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (data.layout !== undefined && !VALID_LAYOUTS.has(data.layout)) {
    errors.push(`cards.layout must be "grid" or "list" (got "${data.layout}")`);
  }
  if (!Array.isArray(data.cards)) { errors.push("cards.cards must be an array"); return; }
  if (data.cards.length < reg.minItems) errors.push(`cards needs at least ${reg.minItems} card`);
  if (data.cards.length > reg.maxItems) errors.push(`cards supports max ${reg.maxItems} cards`);
  for (let i = 0; i < data.cards.length; i++) {
    const card = data.cards[i]; if (!card) continue;
    requireIcon(card.icon, `cards[${i}].icon`, errors);
    requireBilingual(card.heading, `cards[${i}].heading`, errors);
    requireBilingual(card.text, `cards[${i}].text`, errors);
    if (card.link !== undefined && typeof card.link !== "string") errors.push(`cards[${i}].link must be a string`);
    if (card.color !== undefined && typeof card.color !== "string") errors.push(`cards[${i}].color must be a string`);
    if (card.metric !== undefined && typeof card.metric !== "string") errors.push(`cards[${i}].metric must be a string`);
  }
  if (data.footnote !== undefined) requireBilingual(data.footnote, "cards.footnote", errors);
}

function validateTips(data: Partial<TipsPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.tips)) { errors.push("tips.tips must be an array"); return; }
  if (data.tips.length < reg.minItems) errors.push(`tips needs at least ${reg.minItems} tip`);
  if (data.tips.length > reg.maxItems) errors.push(`tips supports max ${reg.maxItems} tips`);
  for (let i = 0; i < data.tips.length; i++) {
    const tip = data.tips[i]; if (!tip) continue;
    requireIcon(tip.icon, `tips[${i}].icon`, errors);
    requireBilingual(tip.heading, `tips[${i}].heading`, errors);
    requireBilingual(tip.text, `tips[${i}].text`, errors);
    if (!VALID_TIP_LEVELS.has(tip.level)) errors.push(`tips[${i}].level must be "high", "medium", or "low" (got "${tip.level}")`);
  }
}

function validateSchedule(data: Partial<SchedulePayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.entries)) { errors.push("schedule.entries must be an array"); return; }
  if (data.entries.length < reg.minItems) errors.push(`schedule needs at least ${reg.minItems} entry`);
  if (data.entries.length > reg.maxItems) errors.push(`schedule supports max ${reg.maxItems} entries`);
  for (let i = 0; i < data.entries.length; i++) {
    const entry = data.entries[i]; if (!entry) continue;
    requireBilingual(entry.label, `entries[${i}].label`, errors);
    if (entry.date !== undefined && typeof entry.date !== "string") errors.push(`entries[${i}].date must be a string`);
    if (entry.time !== undefined && typeof entry.time !== "string") errors.push(`entries[${i}].time must be a string`);
    if (entry.endTime !== undefined && typeof entry.endTime !== "string") errors.push(`entries[${i}].endTime must be a string`);
    if (entry.highlight !== undefined && typeof entry.highlight !== "boolean") errors.push(`entries[${i}].highlight must be boolean`);
    if (entry.description !== undefined) requireBilingual(entry.description, `entries[${i}].description`, errors);
  }
  if (data.footnote !== undefined) requireBilingual(data.footnote, "schedule.footnote", errors);
}

function validateTable(data: Partial<TablePayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.columns)) { errors.push("table.columns must be an array"); return; }
  if (data.columns.length < 1) errors.push("table needs at least 1 column");
  if (data.columns.length > 10) errors.push("table supports max 10 columns");

  const keys = new Set<string>();
  for (let i = 0; i < data.columns.length; i++) {
    const col = data.columns[i]; if (!col) continue;
    if (typeof col.key !== "string" || col.key.length === 0) errors.push(`columns[${i}].key is required`);
    if (keys.has(col.key)) errors.push(`columns[${i}].key "${col.key}" is duplicated`);
    keys.add(col.key);
    requireBilingual(col.header, `columns[${i}].header`, errors);
    if (!VALID_COL_TYPES.has(col.type)) errors.push(`columns[${i}].type must be text/number/boolean/icon (got "${col.type}")`);
  }

  if (!Array.isArray(data.rows)) { errors.push("table.rows must be an array"); return; }
  if (data.rows.length < reg.minItems) errors.push(`table needs at least ${reg.minItems} row`);
  if (data.rows.length > reg.maxItems) errors.push(`table supports max ${reg.maxItems} rows`);

  if (data.caption !== undefined) requireBilingual(data.caption, "table.caption", errors);
}

// ───── P3 validators ─────

function validateHighlight(data: Partial<HighlightPayload>, errors: string[]): void {
  requireBilingual(data.name, "highlight.name", errors);
  requireIcon(data.icon, "highlight.icon", errors);
  requireBilingual(data.description, "highlight.description", errors);
  if (!Array.isArray(data.features)) { errors.push("highlight.features must be an array"); return; }
  for (let i = 0; i < data.features.length; i++) {
    requireBilingual(data.features[i], `highlight.features[${i}]`, errors);
  }
  if (data.link !== undefined && typeof data.link !== "string") errors.push("highlight.link must be a string");
}

function validatePhrase(data: Partial<PhrasePayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.phrases)) { errors.push("phrase.phrases must be an array"); return; }
  if (data.phrases.length < reg.minItems) errors.push(`phrase needs at least ${reg.minItems} phrase`);
  if (data.phrases.length > reg.maxItems) errors.push(`phrase supports max ${reg.maxItems} phrases`);
  for (let i = 0; i < data.phrases.length; i++) {
    const p = data.phrases[i]; if (!p) continue;
    if (typeof p.local !== "string" || p.local.length === 0) errors.push(`phrases[${i}].local is required`);
    requireBilingual(p.translation, `phrases[${i}].translation`, errors);
    if (p.pronunciation !== undefined && typeof p.pronunciation !== "string") errors.push(`phrases[${i}].pronunciation must be a string`);
  }
}

function validateInfo(data: Partial<InfoPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.blocks)) { errors.push("info.blocks must be an array"); return; }
  if (data.blocks.length < reg.minItems) errors.push(`info needs at least ${reg.minItems} block`);
  if (data.blocks.length > reg.maxItems) errors.push(`info supports max ${reg.maxItems} blocks`);
  for (let i = 0; i < data.blocks.length; i++) {
    const block = data.blocks[i]; if (!block) continue;
    requireIcon(block.icon, `blocks[${i}].icon`, errors);
    requireBilingual(block.heading, `blocks[${i}].heading`, errors);
    requireBilingual(block.text, `blocks[${i}].text`, errors);
  }
}

function validatePlanner(data: Partial<PlannerPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.destinations)) { errors.push("planner.destinations must be an array"); return; }
  if (data.destinations.length < reg.minItems) errors.push(`planner needs at least ${reg.minItems} destination`);
  if (data.destinations.length > reg.maxItems) errors.push(`planner supports max ${reg.maxItems} destinations`);
  for (let i = 0; i < data.destinations.length; i++) {
    const d = data.destinations[i]; if (!d) continue;
    requireBilingual(d.name, `destinations[${i}].name`, errors);
    requireBilingual(d.description, `destinations[${i}].description`, errors);
    requireIcon(d.icon, `destinations[${i}].icon`, errors);
    if (d.tags !== undefined && !Array.isArray(d.tags)) errors.push(`destinations[${i}].tags must be an array`);
  }
}

function validateWeather(data: Partial<WeatherPayload>, reg: TemplateRegistryEntry, errors: string[]): void {
  if (!Array.isArray(data.months)) { errors.push("weather.months must be an array"); return; }
  if (data.months.length < reg.minItems) errors.push(`weather needs at least ${reg.minItems} month`);
  if (data.months.length > reg.maxItems) errors.push(`weather supports max ${reg.maxItems} months`);
  for (let i = 0; i < data.months.length; i++) {
    const m = data.months[i]; if (!m) continue;
    requireBilingual(m.month, `months[${i}].month`, errors);
    requireIcon(m.icon, `months[${i}].icon`, errors);
    if (typeof m.tempHigh !== "number") errors.push(`months[${i}].tempHigh must be a number`);
    if (typeof m.tempLow !== "number") errors.push(`months[${i}].tempLow must be a number`);
    if (typeof m.rain !== "number") errors.push(`months[${i}].rain must be a number`);
  }
}
