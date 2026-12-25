/**
 * Hotel area comparison for the "hotel-area" article.
 *
 * Shows key stay areas with practical comparison.
 * Data from approved hotel-area article + candidate JSON (s046-s049).
 * Visual reference: PDF page 33.
 */

interface Area {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  descEn: string;
  descPt: string;
  tipEn: string;
  tipPt: string;
}

const AREAS: Area[] = [
  {
    nameEn: "Near Itu",
    namePt: "Perto de Itu",
    icon: "holiday_village",
    color: "#2db6a6",
    descEn: "Shortest ride to the festival. Hotels and sítios.",
    descPt: "Menor trajeto até o festival. Hotéis e sítios.",
    tipEn: "⚠ Check the last ride back — it can sell out.",
    tipPt: "⚠ Confira a última condução de volta — esgota rápido.",
  },
  {
    nameEn: "Jundiaí / Campinas",
    namePt: "Jundiaí / Campinas",
    icon: "apartment",
    color: "var(--accent)",
    descEn: "More hotel options and restaurants. Longer ride.",
    descPt: "Mais opções de hotel e restaurantes. Trajeto mais longo.",
    tipEn: "⚠ Compare shuttle vs driving. Add toll + fuel cost.",
    tipPt: "⚠ Compare shuttle vs carro. Some pedágio + gasolina.",
  },
  {
    nameEn: "São Paulo",
    namePt: "São Paulo",
    icon: "location_city",
    color: "var(--muted)",
    descEn: "Big city base. Add long drives to and from the festival.",
    descPt: "Base na capital. Inclua viagens longas de ida e volta.",
    tipEn: "Best if you're extending your trip. See the SP guide.",
    tipPt: "Ideal se vai estender a viagem. Veja o guia de SP.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function AreaCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual area-compare" data-testid="guide-visual-hotel-area">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {AREAS.map((area, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${area.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: area.color }}>{area.icon}</span>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                {lang === "pt" ? area.namePt : area.nameEn}
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 4px 28px", lineHeight: 1.5 }}>
              {lang === "pt" ? area.descPt : area.descEn}
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              {(() => {
                const rawTip = lang === "pt" ? area.tipPt : area.tipEn;
                const isObligation = rawTip.startsWith("⚠");
                const tipText = rawTip.replace(/^⚠\s*/, "");
                return (
                  <>
                    <span className="ms" style={{ fontSize: 14, color: isObligation ? "var(--accent)" : area.color }}>
                      {isObligation ? "warning" : "tips_and_updates"}
                    </span>
                    <span style={{ fontSize: 12, color: isObligation ? "var(--ink)" : "var(--muted)", fontStyle: "italic" }}>
                      {tipText}
                    </span>
                  </>
                );
              })()}
            </div>
          </div>
        ))}
      </div>

      {/* Key advice */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>route</span>
          {lang === "pt"
            ? "Comece pelo ponto de desembarque. Some o custo até o hotel antes de decidir."
            : "Start with the drop-off point. Price the last ride to the hotel before you decide."}
        </p>
      </div>
    </div>
  );
}
