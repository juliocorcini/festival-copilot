/**
 * Safety tips visual for the "luz-safety" article.
 *
 * Shows practical safety tips as cards with priority indicators.
 * Data from approved luz-safety article content.
 */

interface Tip {
  icon: string;
  headingEn: string;
  headingPt: string;
  textEn: string;
  textPt: string;
  level: "high" | "medium";
}

const TIPS: Tip[] = [
  {
    icon: "visibility",
    headingEn: "Stay aware at Luz station",
    headingPt: "Atenção na estação da Luz",
    textEn: "Luz is busy. Keep valuables in your front pocket and bags zipped.",
    textPt: "A Luz é movimentada. Mantenha objetos de valor no bolso da frente e bolsas fechadas.",
    level: "high",
  },
  {
    icon: "group",
    headingEn: "Travel with your group",
    headingPt: "Viaje em grupo",
    textEn: "Avoid walking alone late at night. Stick with your friends, especially after the last set.",
    textPt: "Evite andar sozinho à noite. Fique com seus amigos, especialmente após o último show.",
    level: "high",
  },
  {
    icon: "smartphone",
    headingEn: "Phone out of sight",
    headingPt: "Celular guardado",
    textEn: "Use your phone quickly and put it back. Don't walk with it in your hand.",
    textPt: "Use o celular rapidamente e guarde. Não ande com ele na mão.",
    level: "medium",
  },
  {
    icon: "local_taxi",
    headingEn: "Use official transport",
    headingPt: "Use transporte oficial",
    textEn: "Take the official shuttle or a registered ride app. Avoid unlicensed vehicles.",
    textPt: "Use o shuttle oficial ou app de transporte. Evite veículos sem registro.",
    level: "medium",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function SafetyTips({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual safety-tips" data-testid="guide-visual-luz-safety">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {TIPS.map((tip, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 12,
              padding: "12px 14px",
              borderRadius: 10,
              borderLeft: `3px solid ${tip.level === "high" ? "#e74c3c" : "var(--accent)"}`,
            }}
          >
            <span
              className="ms"
              style={{
                fontSize: 20,
                color: tip.level === "high" ? "#e74c3c" : "var(--accent)",
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              {tip.icon}
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 2 }}>
                {lang === "pt" ? tip.headingPt : tip.headingEn}
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
                {lang === "pt" ? tip.textPt : tip.textEn}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
