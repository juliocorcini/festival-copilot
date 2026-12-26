/**
 * Edition-scoped, content-driven layouts for reviewed independent FAQs.
 * This is a presentation layer only: no facts, times, maps, numbers, images,
 * links, or editorial status are generated here. Every visible answer block
 * is the corresponding live catalog block, in its original language/order.
 */
import type { GuideArticle, GuideBlock } from "../../../domain/guide";
import { GuideIcon } from "./GuideIcon";
import "./reviewedFaqBlocks.css";

type LayoutKind = "steps" | "checklist" | "comparison" | "cards" | "emergency";
interface Layout {
  kind: LayoutKind;
  icon: string;
}

const BR_EDITION = "tomorrowland-brasil-2027";
export const REVIEWED_FAQ_LAYOUTS: Readonly<Record<string, Layout>> = {
  "sp-historic-centre-safety": { kind: "checklist", icon: "location_city" },
  "metro-how-to": { kind: "steps", icon: "location_on" },
  "brazil-voltage": { kind: "comparison", icon: "tips_and_updates" },
  "pix-traveler": { kind: "cards", icon: "account_balance" },
  "festival-ride-back": { kind: "comparison", icon: "directions_car" },
  "lost-belongings": { kind: "checklist", icon: "shopping_bag" },
  "festival-medical-help": { kind: "emergency", icon: "add_circle" },
  "brazil-emergency-numbers": { kind: "emergency", icon: "add_circle" },
  "festival-shuttle-stops": { kind: "cards", icon: "directions_bus" },
  "dreamville-shuttle": { kind: "cards", icon: "directions_bus" },
  "ticket-checkout": { kind: "checklist", icon: "confirmation_number" },
  "no1-ticket": { kind: "comparison", icon: "confirmation_number" },
  "festival-mobile-signal": { kind: "comparison", icon: "tips_and_updates" },
  "itu-rain": { kind: "checklist", icon: "water" },
  "vcp-to-sao-paulo": { kind: "comparison", icon: "flight" },
  "ticket-waiting-list": { kind: "cards", icon: "event" },
  "festival-entry-id": { kind: "checklist", icon: "badge" },
  "camp-first-hour": { kind: "steps", icon: "roofing" },
  "pearls-topup": { kind: "cards", icon: "account_balance" },
  "pearls-balance-problem": { kind: "checklist", icon: "receipt_long" },
  "festival-consent-respect": { kind: "checklist", icon: "self_improvement" },
  "sp-beach-water-safety": { kind: "checklist", icon: "water" },
  "ilhabela-ferry": { kind: "cards", icon: "sailing" },
};

/** Do not inherit Brazil-specific rendering in future or other editions.
 *  A real authored template remains authoritative and is never replaced. */
export function reviewedFaqLayout(
  edition: string,
  article: Pick<GuideArticle, "slug" | "blocks" | "templateType" | "templatePayload">,
): Layout | undefined {
  if (edition !== BR_EDITION || !article.blocks.length || (article.templateType && article.templatePayload)) return;
  return Object.prototype.hasOwnProperty.call(REVIEWED_FAQ_LAYOUTS, article.slug)
    ? REVIEWED_FAQ_LAYOUTS[article.slug] : undefined;
}

export function ReviewedFaqBlocks({ blocks, lang, layout }: {
  blocks: GuideBlock[];
  lang: "en" | "pt";
  layout: Layout;
}): JSX.Element {
  // The two sequential guides already carry approved numbered headings;
  // using an ordered list avoids inventing additional displayed step numbers.
  const ListTag = layout.kind === "steps" ? "ol" : "ul";
  const label = lang === "pt" ? "Detalhes da resposta" : "Answer details";
  return (
    <section className="reviewed-faq" data-testid="reviewed-faq-blocks" data-layout={layout.kind} aria-label={label}>
      <ListTag className="reviewed-faq-list" role="list">
        {blocks.map((block, index) => {
          const heading = block.heading?.[lang] || block.heading?.en;
          const body = block.text[lang] || block.text.en;
          return (
            <li className="reviewed-faq-item" key={index}>
              <span className="reviewed-faq-icon" aria-hidden="true">
                <GuideIcon name={layout.icon} size={21} />
              </span>
              <div className="reviewed-faq-copy">
                {heading && <h2>{heading}</h2>}
                <p className="selectable">{body}</p>
              </div>
            </li>
          );
        })}
      </ListTag>
    </section>
  );
}
