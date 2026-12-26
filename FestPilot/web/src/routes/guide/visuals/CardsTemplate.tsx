/**
 * Cards template renderer — data-driven info/emergency/venue cards.
 * Candidate file: web/src/routes/guide/visuals/CardsTemplate.tsx
 *
 * Covers patterns from: EmergencyCards, NightlifeCards, TransportCards,
 * AccommodationCards, BudgetCards, AccessibilityCards, FoodCards, etc.
 */
import type { CardsPayload, BilingualText } from "../../../domain/guideTemplates";
import { safeHref } from "../../../domain/safeHref";

interface Props { data: CardsPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function CardsTemplate({ data, lang }: Props): JSX.Element {
  const isGrid = data.layout !== "list";

  return (
    <div className="guide-visual cards-template">
      <div
        style={{
          display: isGrid ? "grid" : "flex",
          gridTemplateColumns: isGrid ? "repeat(auto-fit, minmax(140px, 1fr))" : undefined,
          flexDirection: isGrid ? undefined : "column",
          gap: 10,
        }}
      >
        {data.cards.map((card, i) => (
          <CardItem key={i} card={card} lang={lang} isGrid={isGrid} />
        ))}
      </div>
      {data.footnote && (
        <div
          className="glass"
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            marginTop: 10,
            borderLeft: "3px solid var(--accent)",
          }}
        >
          <p style={{ fontSize: 12, color: "var(--muted)", margin: 0, lineHeight: 1.4, fontStyle: "italic" }}>
            {t(data.footnote, lang)}
          </p>
        </div>
      )}
    </div>
  );
}

interface CardItemProps {
  card: CardsPayload["cards"][number];
  lang: "en" | "pt";
  isGrid: boolean;
}

function CardItem({ card, lang, isGrid }: CardItemProps): JSX.Element {
  const content = (
    <div
      className="glass"
      style={{
        borderRadius: 12,
        padding: isGrid ? 14 : "12px 14px",
        borderTop: isGrid ? `3px solid ${card.color ?? "var(--accent)"}` : undefined,
        borderLeft: isGrid ? undefined : `3px solid ${card.color ?? "var(--accent)"}`,
        display: isGrid ? "block" : "flex",
        alignItems: isGrid ? undefined : "center",
        gap: isGrid ? undefined : 12,
        textAlign: isGrid ? "center" : "left",
      }}
    >
      <span
        className="ms"
        style={{
          fontSize: isGrid ? 28 : 24,
          color: card.color ?? "var(--accent)",
          display: isGrid ? "block" : "inline-flex",
          marginBottom: isGrid ? 6 : 0,
          flexShrink: 0,
        }}
      >
        {card.icon}
      </span>
      <div style={{ flex: isGrid ? undefined : 1 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
          {t(card.heading, lang)}
        </div>
        {card.metric && (
          <div
            style={{
              fontSize: 22,
              fontWeight: 800,
              color: card.color ?? "var(--accent)",
              fontFamily: "'Oswald', sans-serif",
              margin: "4px 0",
            }}
          >
            {card.metric}
          </div>
        )}
        <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.4 }}>
          {t(card.text, lang)}
        </div>
      </div>
    </div>
  );

  if (safeHref(card.link)) {
    return (
      <a
        href={safeHref(card.link)!}
        target="_blank"
        rel="noopener noreferrer"
        style={{ textDecoration: "none", color: "inherit" }}
      >
        {content}
      </a>
    );
  }

  return content;
}
