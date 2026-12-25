/**
 * Camping tips for the "pitch" article.
 *
 * Visual tips for where to pitch your tent in Magnificent Greens.
 * Data from approved pitch article + candidate JSON (s057, s058).
 * Visual reference: PDF page 38.
 */

interface Tip {
  icon: string;
  headingEn: string;
  headingPt: string;
  textEn: string;
  textPt: string;
}

const TIPS: Tip[] = [
  {
    icon: "my_location",
    headingEn: "Four tents in from a main path",
    headingPt: "Quatro barracas do caminho principal",
    textEn: "Near the middle of the open area. Close enough to walk, far enough to sleep.",
    textPt: "Perto do meio da área aberta. Perto o bastante para caminhar, longe o bastante para dormir.",
  },
  {
    icon: "group",
    headingEn: "Camp as a group",
    headingPt: "Acampe em grupo",
    textEn: "Look for the same colour wristband to know you're in the right zone. Set a landmark for your row.",
    textPt: "A pulseira da mesma cor indica sua zona. Combine um ponto de referência na fileira.",
  },
  {
    icon: "wb_sunny",
    headingEn: "Think about shade",
    headingPt: "Pense na sombra",
    textEn: "Tents heat up fast in the sun. If there's a tree line or shade structure, consider it.",
    textPt: "A barraca esquenta rápido no sol. Se tiver sombra ou árvores por perto, considere.",
  },
  {
    icon: "flashlight",
    headingEn: "Mark your tent at night",
    headingPt: "Marque a barraca à noite",
    textEn: "Thousands of tents look the same in the dark. Tie something visible to your tent or use a small LED.",
    textPt: "Milhares de barracas iguais no escuro. Amarre algo visível ou use uma pequena luz LED.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function CampingTips({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual camping-tips" data-testid="guide-visual-pitch">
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
              borderLeft: "3px solid var(--accent)",
            }}
          >
            <span
              className="ms"
              style={{ fontSize: 20, color: "var(--accent)", flexShrink: 0, marginTop: 1 }}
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
