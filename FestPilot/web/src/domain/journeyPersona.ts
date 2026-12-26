/**
 * Journey Mode — persona / personalization logic.
 *
 * The persona collects a few optional questions to personalize the Essential
 * mode. Answers HIGHLIGHT relevant content (collapsed sections with reason) —
 * they NEVER hide chapters or critical information.
 *
 * Key design rule (from Dave's editorial review):
 *   "personalização apenas destaca, nunca esconde capítulos"
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AccommodationType = "dreamville" | "hotel" | "other" | "unsure";
export type TransportType = "flight" | "bus" | "car" | "train" | "unsure";
export type OtherCitiesAnswer = "yes" | "no" | "maybe";
export type SpPeriodAnswer = "festival-only" | "extra-days" | "unsure";

export interface JourneyPersona {
  /** Where the user is staying. */
  accommodation: AccommodationType;
  /** How the user is getting to SP. */
  transport: TransportType;
  /** Whether the user plans to visit cities beyond SP (Rio, Floripa, etc.). */
  otherCities: OtherCitiesAnswer;
  /** How long the user stays in SP — just the festival or extra days? */
  spPeriod: SpPeriodAnswer;
}

export interface PersonaQuestion {
  id: keyof JourneyPersona;
  titleKey: string;
  icon: string;
  options: PersonaOption[];
}

export interface PersonaOption {
  value: string;
  labelKey: string;
  icon: string;
}

// ---------------------------------------------------------------------------
// Default / empty persona
// ---------------------------------------------------------------------------

export const DEFAULT_PERSONA: JourneyPersona = {
  accommodation: "unsure",
  transport: "unsure",
  otherCities: "maybe",
  spPeriod: "unsure",
};

// ---------------------------------------------------------------------------
// Questions definition
// ---------------------------------------------------------------------------

export const PERSONA_QUESTIONS: PersonaQuestion[] = [
  {
    id: "accommodation",
    titleKey: "journey.persona.accommodation",
    icon: "bed",
    options: [
      { value: "dreamville", labelKey: "journey.persona.accommodation.dv", icon: "camping" },
      { value: "hotel", labelKey: "journey.persona.accommodation.hotel", icon: "hotel" },
      { value: "other", labelKey: "journey.persona.accommodation.other", icon: "home" },
      { value: "unsure", labelKey: "journey.persona.accommodation.unsure", icon: "help_outline" },
    ],
  },
  {
    id: "transport",
    titleKey: "journey.persona.transport",
    icon: "commute",
    options: [
      { value: "flight", labelKey: "journey.persona.transport.flight", icon: "flight" },
      { value: "bus", labelKey: "journey.persona.transport.bus", icon: "directions_bus" },
      { value: "car", labelKey: "journey.persona.transport.car", icon: "directions_car" },
      { value: "train", labelKey: "journey.persona.transport.train", icon: "train" },
      { value: "unsure", labelKey: "journey.persona.transport.unsure", icon: "help_outline" },
    ],
  },
  {
    id: "otherCities",
    titleKey: "journey.persona.otherCities",
    icon: "public",
    options: [
      { value: "yes", labelKey: "journey.persona.otherCities.yes", icon: "check_circle" },
      { value: "no", labelKey: "journey.persona.otherCities.no", icon: "cancel" },
      { value: "maybe", labelKey: "journey.persona.otherCities.maybe", icon: "help_outline" },
    ],
  },
  {
    id: "spPeriod",
    titleKey: "journey.persona.spPeriod",
    icon: "calendar_month",
    options: [
      { value: "festival-only", labelKey: "journey.persona.spPeriod.festivalOnly", icon: "event" },
      { value: "extra-days", labelKey: "journey.persona.spPeriod.extraDays", icon: "date_range" },
      { value: "unsure", labelKey: "journey.persona.spPeriod.unsure", icon: "help_outline" },
    ],
  },
];

// ---------------------------------------------------------------------------
// Persona → badge logic
// ---------------------------------------------------------------------------

export type PersonaBadge = "dv" | "hotel" | "undefined";

export function badgeFor(persona: JourneyPersona): PersonaBadge {
  if (persona.accommodation === "dreamville") return "dv";
  if (persona.accommodation === "hotel") return "hotel";
  return "undefined";
}

export const BADGE_COLORS: Record<PersonaBadge, { bg: string; text: string }> = {
  dv: { bg: "#7c3aed", text: "#f5f0e6" },
  hotel: { bg: "#ec4899", text: "#f5f0e6" },
  undefined: { bg: "#6b7280", text: "#f5f0e6" },
};

export const BADGE_LABELS: Record<PersonaBadge, { pt: string; en: string }> = {
  dv: { pt: "DreamVille", en: "DreamVille" },
  hotel: { pt: "Hotel", en: "Hotel" },
  undefined: { pt: "Personalizar", en: "Customize" },
};

// ---------------------------------------------------------------------------
// Collapse logic
// ---------------------------------------------------------------------------

/**
 * Determine whether a chapter's secondary content should be collapsed
 * in Essential mode, given the user's persona answers.
 *
 * Returns null if NOT collapsed, or an i18n key with the reason if collapsed.
 */
export function shouldCollapseChapter(
  chapterId: string,
  collapseField: "accommodation" | "transport" | "otherCities" | "spPeriod" | undefined,
  collapseReasonKey: string | undefined,
  persona: JourneyPersona,
): string | null {
  if (!collapseField || !collapseReasonKey) return null;

  switch (collapseField) {
    case "accommodation":
      // DreamVille chapter collapsed for hotel users (and vice versa for stay chapter)
      if (chapterId === "dreamville" && persona.accommodation === "hotel") return collapseReasonKey;
      if (chapterId === "stay" && persona.accommodation === "dreamville") return collapseReasonKey;
      // "unsure" and "other" → show everything
      return null;

    case "otherCities":
      if (persona.otherCities === "no") return collapseReasonKey;
      return null;

    case "spPeriod":
      if (persona.spPeriod === "festival-only") return collapseReasonKey;
      return null;

    default:
      return null;
  }
}
