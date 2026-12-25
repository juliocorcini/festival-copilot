/**
 * Ipanema vs Copacabana comparison for the "rio" article.
 *
 * Side-by-side beach comparison with Julio's preference.
 * Data from approved rio article (PDF p63).
 */

interface BeachOption {
  name: string;
  icon: string;
  color: string;
  proEn: string;
  proPt: string;
  conEn: string;
  conPt: string;
}

const OPTIONS: BeachOption[] = [
  {
    name: "Ipanema",
    icon: "self_improvement",
    color: "var(--accent)",
    proEn: "Quieter pace. Walk to Copacabana for a change.",
    proPt: "Ritmo mais tranquilo. Caminhe até Copacabana.",
    conEn: "Usually pricier accommodation",
    conPt: "Hospedagem geralmente mais cara",
  },
  {
    name: "Copacabana",
    icon: "hotel",
    color: "#2db6a6",
    proEn: "Better prices. Good access to sights.",
    proPt: "Preços melhores. Bom acesso a pontos turísticos.",
    conEn: "Busier streets and more crowded beach",
    conPt: "Ruas mais movimentadas e praia mais cheia",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function RioCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual rio-compare" data-testid="guide-visual-rio">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {OPTIONS.map((opt, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: `3px solid ${opt.color}`,
              position: "relative",
            }}
          >
            {i === 0 && (
              <div style={{ position: "absolute", top: 8, right: 10, fontSize: 10, fontWeight: 700, color: "var(--accent)", textTransform: "uppercase", letterSpacing: 1 }}>
                {lang === "pt" ? "Preferido" : "Julio's pick"}
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="ms" style={{ fontSize: 22, color: opt.color }}>{opt.icon}</span>
              <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>{opt.name}</div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 4, marginLeft: 30, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 14, color: "#27ae60", flexShrink: 0 }}>add_circle</span>
              <span style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.4 }}>{lang === "pt" ? opt.proPt : opt.proEn}</span>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 4, marginLeft: 30 }}>
              <span className="ms" style={{ fontSize: 14, color: "var(--muted)", flexShrink: 0 }}>do_not_disturb_on</span>
              <span style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.4 }}>{lang === "pt" ? opt.conPt : opt.conEn}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5, fontStyle: "italic" }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>thermostat</span>
          {lang === "pt"
            ? "O mar pode ser mais frio do que muitos esperam. Para água mais quente, considere o Nordeste."
            : "The ocean can feel cooler than expected. For warmer water, consider the Northeast."}
        </p>
      </div>
    </div>
  );
}
