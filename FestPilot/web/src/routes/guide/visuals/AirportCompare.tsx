/**
 * Airport comparison for the "airport" article.
 *
 * GRU / CGH / VCP comparison with key facts per airport.
 * Data from approved airport article (s034–s036, s007).
 * Visual reference: PDF page 23.
 */

interface AirportOption {
  code: string;
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  typeEn: string;
  typePt: string;
  features: { en: string; pt: string; kind: "pro" | "neutral" | "warn" }[];
  badge?: { en: string; pt: string };
}

const AIRPORTS: AirportOption[] = [
  {
    code: "GRU",
    nameEn: "GRU / Guarulhos",
    namePt: "GRU / Guarulhos",
    icon: "flight_takeoff",
    color: "#2db6a6",
    typeEn: "International",
    typePt: "Internacional",
    badge: { en: "DreamVille shuttle", pt: "Shuttle DreamVille" },
    features: [
      { en: "30–40 min to São Paulo (light traffic)", pt: "30–40 min até São Paulo (trânsito leve)", kind: "pro" },
      { en: "Airport express train to Luz", pt: "Trem expresso até a Luz", kind: "pro" },
      { en: "Allow longer for downtown or rush hour", pt: "Reserve mais tempo para centro ou horário de pico", kind: "warn" },
    ],
  },
  {
    code: "CGH",
    nameEn: "CGH / Congonhas",
    namePt: "CGH / Congonhas",
    icon: "connecting_airports",
    color: "var(--accent)",
    typeEn: "Domestic",
    typePt: "Nacional",
    features: [
      { en: "Inside São Paulo", pt: "Dentro de São Paulo", kind: "pro" },
      { en: "Line 17 connects to rail network", pt: "Linha 17 liga à rede de trens", kind: "pro" },
      { en: "Check operating hours", pt: "Confira os horários de operação", kind: "warn" },
    ],
  },
  {
    code: "VCP",
    nameEn: "VCP / Viracopos",
    namePt: "VCP / Viracopos",
    icon: "flight_land",
    color: "var(--muted)",
    typeEn: "International · Campinas",
    typePt: "Internacional · Campinas",
    features: [
      { en: "~90 km from São Paulo", pt: "~90 km de São Paulo", kind: "neutral" },
      { en: "Bus to capital can take 90+ min", pt: "Ônibus até a capital pode levar 90+ min", kind: "warn" },
      { en: "Compare if going straight to Itu", pt: "Compare se for direto a Itu", kind: "pro" },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function AirportCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual airport-compare" data-testid="guide-visual-airport">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {AIRPORTS.map((apt) => (
          <div
            key={apt.code}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: `3px solid ${apt.color}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
              <span className="ms" style={{ fontSize: 22, color: apt.color }}>{apt.icon}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? apt.namePt : apt.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? apt.typePt : apt.typeEn}
                </div>
              </div>
              {apt.badge && (
                <span
                  style={{
                    marginLeft: "auto",
                    fontSize: 10,
                    fontWeight: 700,
                    color: apt.color,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    whiteSpace: "nowrap",
                    lineHeight: "22px",
                  }}
                >
                  {lang === "pt" ? apt.badge.pt : apt.badge.en}
                </span>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 30 }}>
              {apt.features.map((f, j) => {
                const text = lang === "pt" ? f.pt : f.en;
                const iconName = f.kind === "pro" ? "check" : f.kind === "warn" ? "warning" : "remove";
                const iconColor =
                  f.kind === "pro" ? "#2db6a6" : f.kind === "warn" ? "var(--accent)" : "var(--muted)";
                return (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <span className="ms" style={{ fontSize: 13, color: iconColor }}>{iconName}</span>
                    <span style={{ fontSize: 12, color: "var(--ink)" }}>{text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
