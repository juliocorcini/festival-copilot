/**
 * Shared Guide Template Validation — pure module, no React/DOM dependencies.
 *
 * Re-exports validation functions from web's domain layer for server consumption.
 * The domain module (guideTemplates.ts) is already pure TypeScript — no React imports.
 * This file serves as the explicit boundary: server imports from here, never from web directly.
 *
 * @module shared/guideTemplateValidation
 */

export {
  validateTemplatePayload,
  type ValidationResult,
  type TemplateType,
  TEMPLATE_TYPES,
} from "../web/src/domain/guideTemplates";
