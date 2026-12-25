/**
 * Weather overview visual for the "weather" article.
 *
 * Shows climate summary for Itu on festival dates (30 Apr + 1-2 May):
 * mean high/low, sun/rain conditions, practical recommendations.
 *
 * Data: from approved weather.json pageContentEn/Pt with sources s030-s033.
 * Visual reference: PDF page 20.
 */

// ---------------------------------------------------------------------------
// Data from approved weather.json
// ---------------------------------------------------------------------------

interface ClimateCard {
  icon: string;
  headingEn: string;
  headingPt: string;
  textEn: string;
  textPt: string;
}

const CLIMATE_CARDS: ClimateCard[] = [
  {
    icon: "wb_sunny",
    headingEn: "In the sun",
    headingPt: "Sob o sol",
    textEn: "Pack breathable clothes, sunscreen and comfortable shoes. The estimated high reached 33.8°C (93°F) on 2 May 2024.",
    textPt: "Leve roupa leve, protetor solar e calçado confortável. Em 2 de maio de 2024, a máxima estimada chegou a 33,8°C.",
  },
  {
    icon: "nightlight",
    headingEn: "After the last set",
    headingPt: "Depois do último show",
    textEn: "Bring a dry hoodie and a sleeping mat for camp. It can be 14 to 15°C (57 to 59°F) near dawn.",
    textPt: "Separe um agasalho seco e um isolante para dormir no camping. Pode fazer 14 a 15°C ao amanhecer.",
  },
  {
    icon: "water_drop",
    headingEn: "Can it rain?",
    headingPt: "Pode chover?",
    textEn: "Itu averages 65 mm in April and 65 mm in May, versus 119 mm in October. Bring a poncho and dry socks.",
    textPt: "Em Itu são 65 mm em abril e 65 mm em maio, contra 119 mm em outubro. Leve capa e meias extras.",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function WeatherOverview({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual weather-overview" data-testid="guide-visual-weather">
      {/* Mean temperature badges */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16, justifyContent: "center" }}>
        <TempBadge
          label={lang === "pt" ? "Média máx" : "Mean high"}
          value="28.1°C"
          sub="83°F"
          color="var(--accent)"
          icon="thermostat"
        />
        <TempBadge
          label={lang === "pt" ? "Média mín" : "Mean low"}
          value="16.3°C"
          sub="61°F"
          color="#2db6a6"
          icon="ac_unit"
        />
      </div>

      {/* Period label */}
      <p style={{ fontSize: 11, color: "var(--muted)", textAlign: "center", marginBottom: 16, textTransform: "uppercase", letterSpacing: "0.08em" }}>
        {lang === "pt"
          ? "ITU · 30 ABR + 1 E 2 MAI · 2015 A 2025"
          : "ITU · 30 APR + 1 & 2 MAY · 2015 TO 2025"}
      </p>

      {/* Climate cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {CLIMATE_CARDS.map((card, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 12,
              padding: "12px 14px",
              borderRadius: 10,
            }}
          >
            <span
              className="ms"
              style={{
                fontSize: 22,
                color: i === 0 ? "var(--accent)" : i === 1 ? "#2db6a6" : "var(--help, var(--muted))",
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              {card.icon}
            </span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
                {lang === "pt" ? card.headingPt : card.headingEn}
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
                {lang === "pt" ? card.textPt : card.textEn}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Médias históricas das datas do festival, não previsão do tempo."
          : "Historical averages for festival dates, not a weather forecast."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function TempBadge({ label, value, sub, color, icon }: {
  label: string; value: string; sub: string; color: string; icon: string;
}): JSX.Element {
  return (
    <div
      className="glass"
      style={{
        textAlign: "center",
        padding: "12px 16px",
        borderRadius: 12,
        flex: "1 1 120px",
        maxWidth: 160,
      }}
    >
      <span className="ms" style={{ fontSize: 24, color, display: "block", marginBottom: 4 }}>
        {icon}
      </span>
      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color, fontFamily: "'Oswald', sans-serif" }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: "var(--muted)" }}>{sub}</div>
    </div>
  );
}
