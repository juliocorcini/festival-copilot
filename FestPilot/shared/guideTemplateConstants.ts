/**
 * Shared Guide Template Constants — single source of truth.
 *
 * Both `server` and `web` import from here. Adding a new template type
 * means editing ONLY this file (type + array), and the type system
 * enforces updates in both server and web.
 *
 * @module shared/guideTemplateConstants
 */

/**
 * All valid template types. Union discriminant for payloads.
 * "custom" is code-only (diagrams); all others are data-driven.
 */
export type TemplateType =
  | "compare" | "steps" | "checklist"
  | "cards" | "tips" | "schedule" | "table"
  | "highlight" | "phrase" | "info" | "planner"
  | "weather" | "custom";

/**
 * Ordered array of all template types. Used for validation,
 * iteration, and UI rendering (e.g. admin type selector).
 */
export const TEMPLATE_TYPES: readonly TemplateType[] = Object.freeze([
  "compare", "steps", "checklist", "cards", "tips", "schedule",
  "table", "highlight", "phrase", "info", "planner", "weather", "custom",
] as const);

/** Runtime Set for O(1) membership checks (server validation). */
export const TEMPLATE_TYPES_SET: ReadonlySet<string> = new Set(TEMPLATE_TYPES);

/**
 * Type guard: checks if a string is a valid TemplateType.
 * Use in server validation instead of ad-hoc Set construction.
 */
export function isValidTemplateType(value: string): value is TemplateType {
  return TEMPLATE_TYPES_SET.has(value);
}
