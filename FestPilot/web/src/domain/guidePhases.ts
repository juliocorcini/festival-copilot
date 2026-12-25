/**
 * Guide journey phases — maps categories to journey stages.
 *
 * The hybrid UX groups articles by journey phase (not just category),
 * so users discover content by intention: "What do I need BEFORE?",
 * "How do I GET THERE?", "What happens AT the festival?", "What else?".
 *
 * Phase assignment is data-driven from category IDs, not hardcoded per article.
 */

export interface GuidePhase {
  id: string;
  labelKey: string;
  icon: string;
  categoryIds: string[];
  introPt: string;
  introEn: string;
}

/** Canonical phase definitions — order matters (tab order). */
export const GUIDE_PHASES: GuidePhase[] = [
  {
    id: "antes",
    labelKey: "guide.phase.antes",
    icon: "event_note",
    categoryIds: ["arrival-entry", "tickets", "phone-money-power", "weather-packing"],
    introPt: "Tudo o que você precisa resolver antes de embarcar — documentos, ingressos, chip, clima e mala. Funciona de qualquer lugar do mundo, sem travar conteúdo por data ou GPS.",
    introEn: "Everything you need to sort before you fly — documents, tickets, SIM, weather and packing. Works from anywhere in the world, no location or date gating.",
  },
  {
    id: "viagem",
    labelKey: "guide.phase.viagem",
    icon: "flight",
    categoryIds: ["from-the-airport", "around-s-o-paulo", "stays-shuttles"],
    introPt: "Aeroporto, metrô, hotel, shuttle — como chegar e se mover em São Paulo e Itu.",
    introEn: "Airport, metro, hotel, shuttle — how to get there and get around São Paulo and Itu.",
  },
  {
    id: "durante",
    labelKey: "guide.phase.durante",
    icon: "celebration",
    categoryIds: ["dreamville", "gates-lockers-pearls", "music-friends"],
    introPt: "DreamVille, gates, armários, Pearls, lineup e como encontrar os amigos durante o festival.",
    introEn: "DreamVille, gates, lockers, Pearls, lineup and how to find your friends during the festival.",
  },
  {
    id: "explorar",
    labelKey: "guide.phase.explorar",
    icon: "explore",
    categoryIds: ["s-o-paulo-food", "parties-meetups", "beaches-extra-days"],
    introPt: "Restaurantes, baladas, praias e dias extras — aproveite São Paulo e o Brasil além do festival.",
    introEn: "Restaurants, clubs, beaches and extra days — enjoy São Paulo and Brazil beyond the festival.",
  },
];

/** Map a category ID to its phase. Returns the phase or undefined if unassigned. */
export function phaseForCategory(categoryId: string): GuidePhase | undefined {
  return GUIDE_PHASES.find((p) => p.categoryIds.includes(categoryId));
}
