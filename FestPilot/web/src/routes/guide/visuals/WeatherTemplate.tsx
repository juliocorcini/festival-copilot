/**
 * Weather template renderer — climate overview with temperature badges.
 * Candidate file: web/src/routes/guide/visuals/WeatherTemplate.tsx
 *
 * Covers pattern from: WeatherOverview.
 * Shows monthly weather data with temperature badges and condition cards.
 */
import type { WeatherPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: WeatherPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function WeatherTemplate({ data, lang }: Props): JSX.Element {
  if (data.months.length === 0) return <div />;

  const avgHigh = Math.round(data.months.reduce((s, m) => s + m.tempHigh, 0) / data.months.length * 10) / 10;
  const avgLow = Math.round(data.months.reduce((s, m) => s + m.tempLow, 0) / data.months.length * 10) / 10;

  return (
    <div className="guide-visual weather-template">
      {/* Temperature badges */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16, justifyContent: "center" }}>
        <TempBadge
          label={lang === "pt" ? "Média máx" : "Mean high"}
          value={`${avgHigh}°C`}
          color="var(--accent)"
          icon="thermostat"
        />
        <TempBadge
          label={lang === "pt" ? "Média mín" : "Mean low"}
          value={`${avgLow}°C`}
          color="#2db6a6"
          icon="ac_unit"
        />
      </div>

      {/* Month cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.months.map((month, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 14px",
              borderRadius: 10,
            }}
          >
            <span className="ms" style={{ fontSize: 22, color: "var(--accent)", flexShrink: 0 }}>
              {month.icon}
            </span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                {t(month.month, lang)}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                {month.tempHigh}°C / {month.tempLow}°C · {month.rain}mm
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TempBadge({ label, value, color, icon }: { label: string; value: string; color: string; icon: string }): JSX.Element {
  return (
    <div
      className="glass"
      style={{ textAlign: "center", padding: "12px 16px", borderRadius: 12, flex: "1 1 120px", maxWidth: 160 }}
    >
      <span className="ms" style={{ fontSize: 24, color, display: "block", marginBottom: 4 }}>{icon}</span>
      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color, fontFamily: "'Oswald', sans-serif" }}>
        {value}
      </div>
    </div>
  );
}
