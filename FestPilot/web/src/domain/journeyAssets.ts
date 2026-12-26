/**
 * Journey Mode — contextual asset mapping.
 *
 * Maps article slugs to contextual illustration assets from Dave's pack.
 * Assets live in /public/assets/journey/ and are loaded via standard <img>.
 *
 * Rules (from VISUAL-INVENTORY.md):
 * - Never repeat the same image in consecutive articles within a chapter
 * - Not every article needs a photo — text content is primary
 * - Assets are ILLUSTRATIVE — decorative or contextual, not informational
 * - Draft assets (festival-accessibility, festival-lockers) are for future use only
 * - Chapter covers (ch-*) may be reused for the first article of their chapter
 */

export interface ContextualAsset {
  /** Asset filename (without path). */
  file: string;
  /** Alt text for accessibility (empty string if purely decorative). */
  altPt: string;
  altEn: string;
  /** Whether the image is informative (needs alt) or decorative (alt=""). */
  informative: boolean;
}

/**
 * Map of article slug → contextual asset.
 * Articles not listed here get no contextual image (text-only card).
 * Some articles share the same asset — only the first occurrence per chapter
 * is marked informative; subsequent reuses are decorative.
 *
 * Ordering follows VISUAL-INVENTORY.md § 3 mapping.
 */
export const CONTEXTUAL_ASSETS: Record<string, ContextualAsset> = {
  // ── Chapter 1: Documents & Tickets ────────────────────────────
  "visa": {
    file: "tickets-bracelet.webp",
    altPt: "Pulseira e documentos de festival",
    altEn: "Festival wristband and documents",
    informative: true,
  },
  // "personalize" removed — tickets-bracelet.webp would repeat visa in same viewport (Dave QA V4)

  // ── Chapter 2: Preparation ────────────────────────────────────
  "packing": {
    file: "packing-gear.webp",
    altPt: "Mala e equipamentos para o festival",
    altEn: "Festival luggage and gear",
    informative: true,
  },
  "esim": {
    file: "connectivity-payment.webp",
    altPt: "Smartphone, eSIM e conectividade",
    altEn: "Smartphone, eSIM and connectivity",
    informative: true,
  },
  // "cards" omitted — consecutive with esim, same asset would repeat

  // ── Chapter 3: Transport ──────────────────────────────────────
  "airport": {
    file: "ch-travel-airport.webp",
    altPt: "Ilustração de terminal aéreo com avião",
    altEn: "Illustration of an airport terminal and airplane",
    informative: true,
  },
  "luz-transfer": {
    file: "transportation-rail.webp",
    altPt: "",
    altEn: "",
    informative: false,
  },
  // "cgh-rail" omitted — consecutive with luz-transfer, same asset would repeat
  "shuttle": {
    file: "shuttle-coach.webp",
    altPt: "Ônibus shuttle para o festival",
    altEn: "Festival shuttle coach",
    informative: true,
  },
  // "car" omitted — consecutive with shuttle, same asset would repeat

  // ── Chapter 4: Stay ───────────────────────────────────────────
  "tent-package": {
    file: "tent-packages.webp",
    altPt: "Pacotes de barracas e camping",
    altEn: "Tent packages and camping",
    informative: true,
  },
  // "camp-arrival" omitted — consecutive with tent-package, same asset would repeat

  // ── Chapter 5: DreamVille ─────────────────────────────────────
  "gathering": {
    file: "gathering-night.webp",
    altPt: "Encontro noturno no camping",
    altEn: "Evening gathering at the camp",
    informative: true,
  },
  "comfort": {
    file: "dreamville-comfort.webp",
    altPt: "Área de descanso e conforto no camping",
    altEn: "Rest and comfort area at the camp",
    informative: true,
  },
  // "rest" omitted — consecutive with comfort, same asset would repeat

  // ── Chapter 6: At the Festival ────────────────────────────────
  "allowed": {
    file: "festival-entry.webp",
    altPt: "Entrada do festival e controle",
    altEn: "Festival entrance and control",
    informative: true,
  },
  "pearls": {
    file: "festival-cashless.webp",
    altPt: "Pagamento cashless com pulseira",
    altEn: "Cashless wristband payment",
    informative: true,
  },
  // "tabs" omitted — consecutive with pearls, same asset would repeat
  "meals": {
    file: "festival-food.webp",
    altPt: "Opções de alimentação no festival",
    altEn: "Festival food options",
    informative: true,
  },
  "meetup": {
    file: "friends-meetup.webp",
    altPt: "Encontro de amigos no festival",
    altEn: "Friends meeting at the festival",
    informative: true,
  },

  // ── Chapter 3: São Paulo (now CH-3, before stay) ──────────────
  "sao-paulo": {
    file: "sp-culture.webp",
    altPt: "São Paulo — Pinacoteca e Parque da Luz",
    altEn: "São Paulo — Pinacoteca and Luz Park",
    informative: true,
  },
  "food": {
    file: "sp-food.webp",
    altPt: "Mercadão de São Paulo — gastronomia",
    altEn: "São Paulo Municipal Market — gastronomy",
    informative: true,
  },
  // "dining" omitted — consecutive with food, same asset would repeat
  "shopping": {
    file: "sp-faria-lima.webp",
    altPt: "Faria Lima — região comercial moderna de São Paulo",
    altEn: "Faria Lima — São Paulo modern commercial district",
    informative: true,
  },

  // ── Chapter 6: Festival (now includes preparty/day-one/day-two) ──
  "preparty": {
    file: "sp-nightlife.webp",
    altPt: "Vida noturna em São Paulo",
    altEn: "São Paulo nightlife",
    informative: true,
  },
  // "day-one"/"day-two" — no contextual image, they use guide content

  // ── Chapter 8: Explore ─────────────────────────────────────────
  "clubs": {
    file: "sp-nightlife.webp",
    altPt: "",
    altEn: "",
    informative: false,
  },
  "ilhabela-ferry": {
    file: "ilhabela-ferry.webp",
    altPt: "Ilustração da travessia de balsa entre São Sebastião e Ilhabela",
    altEn: "Illustration of the ferry crossing between São Sebastião and Ilhabela",
    informative: true,
  },
  "laroc": {
    file: "valinhos-laroc.webp",
    altPt: "Laroc Club em Valinhos",
    altEn: "Laroc Club in Valinhos",
    informative: true,
  },
  "rio": {
    file: "rio-scenic.webp",
    altPt: "Rio de Janeiro — paisagem icônica",
    altEn: "Rio de Janeiro — iconic landscape",
    informative: true,
  },
  "floripa": {
    file: "floripa-beaches.webp",
    altPt: "Praias de Florianópolis",
    altEn: "Florianópolis beaches",
    informative: true,
  },
  // "beach" omitted — consecutive with floripa, same asset would repeat
  "northeast": {
    file: "northeast-coast.webp",
    altPt: "Litoral nordestino brasileiro",
    altEn: "Brazilian northeast coast",
    informative: true,
  },

  // ── Pending integration (JULIO-APPROVED-RELEASE, 26 Dec) ─────
  // Asset metadata does not publish content. Render only from the public catalog.
  "accessible-festival": { file: "festival-accessibility.webp", altPt: "Acessibilidade e assistência no festival", altEn: "Accessibility and assistance at the festival", informative: true },
  // These assets are only visible when the Brazil 2027 catalog contains the published article.
  "bracelet-delivery": {
    file: "bracelet-delivery.webp",
    altPt: "Ilustração de preparação e entrega de pulseira",
    altEn: "Illustration of wristband preparation and delivery",
    informative: true,
  },
  "medication": {
    file: "festival-medication.webp",
    altPt: "Ilustração de medicamentos e documentos para o festival",
    altEn: "Illustration of medication and documents for the festival",
    informative: true,
  },
  "ticket-change-refund": { file: "tickets-bracelet.webp", altPt: "Pulseira e documentos do festival", altEn: "Festival wristband and documents", informative: true },
  "access-reentry": { file: "festival-entry.webp", altPt: "Entrada e controle de acesso do festival", altEn: "Festival entry and access control", informative: true },
  "sp-pinacoteca-luz": { file: "sp-culture.webp", altPt: "Pinacoteca e Parque da Luz, São Paulo", altEn: "Pinacoteca and Luz Park, São Paulo", informative: true },
  "sp-arrival-return": { file: "sp-bridge.webp", altPt: "Ponte Estaiada, São Paulo", altEn: "Cable-stayed bridge, São Paulo", informative: true },
  // "hotel-neighborhood": { file: TBD (Global Journey context), ... }
  // Slug aliases for existing images:
  //   shuttle-coach → shuttle, tent-packages → camp-arrival,
  //   connectivity-payment → cards
};

/** Get the asset for a slug. Returns null if no contextual asset. */
export const BRAZIL_GUIDE_EDITION = "tomorrowland-brasil-2027";

export function contextualAssetForSlug(slug: string, editionSlug: string): ContextualAsset | null {
  if (editionSlug !== BRAZIL_GUIDE_EDITION) return null;
  return CONTEXTUAL_ASSETS[slug] ?? null;
}

/** Base path for journey assets. */
export const JOURNEY_ASSET_BASE = "/assets/journey";

/**
 * Determine the visual tier for an article card.
 *
 * - hero: Article has a contextual image → large card with photo
 * - mid:  First 3 articles without image in a chapter → icon + title + summary
 * - mini: Remaining articles → compact row
 *
 * Safety articles (help, luz-safety, allowed, last-entry) always get at least mid tier.
 */
export function tierForArticle(
  slug: string,
  indexInChapter: number,
  isSafety: boolean,
  editionSlug: string,
): "hero" | "mid" | "mini" {
  // The airport artwork is already the chapter cover; keep it for Q&A detail only.
  if (slug === "airport" && editionSlug === BRAZIL_GUIDE_EDITION) return "mid";
  if (contextualAssetForSlug(slug, editionSlug)) return "hero";
  if (slug === "location" && editionSlug === BRAZIL_GUIDE_EDITION) return "hero"; // hosts inline BrazilSchematicMap
  if (isSafety) return "mid";
  if (indexInChapter < 3) return "mid";
  return "mini";
}
