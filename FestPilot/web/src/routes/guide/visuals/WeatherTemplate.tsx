/**
 * WeatherTemplate — a11y patched candidate.
 * Changes: role="list"/listitem on months, aria-label on badges, lang on text.
 * Candidate: replace web/src/routes/guide/visuals/WeatherTemplate.tsx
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
      <div style={{ display: "flex", gap: 10, marginBottom: 16, justifyContent: "center" }} role="group" aria-label={lang === "pt" ? "Resumo de temperatura" : "Temperature summary"}>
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

      <ul role="list" aria-label={lang === "pt" ? "Dados mensais" : "Monthly data"} style={{ display: "flex", flexDirection: "column", gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
        {data.months.map((month, i) => (
          <li
            key={i}
            role="listitem"
            aria-label={`${t(month.month, lang)}: ${month.tempHigh}°C / ${month.tempLow}°C, ${month.rain}mm`}
            className="glass"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 14px",
              borderRadius: 10,
            }}
          >
            <span className="ms" aria-hidden="true" style={{ fontSize: 22, color: "var(--accent)", flexShrink: 0 }}>
              {month.icon}
            </span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }} lang={lang}>
                {t(month.month, lang)}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                {month.tempHigh}°C / {month.tempLow}°C · {month.rain}mm
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TempBadge({ label, value, color, icon }: { label: string; value: string; color: string; icon: string }): JSX.Element {
  return (
    <div
      className="glass"
      role="status"
      aria-label={`${label}: ${value}`}
      style={{ textAlign: "center", padding: "12px 16px", borderRadius: 12, flex: "1 1 120px", maxWidth: 160 }}
    >
      <span className="ms" aria-hidden="true" style={{ fontSize: 24, color, display: "block", marginBottom: 4 }}>{icon}</span>
      <div style={{ fontSize: 10, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 2 }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color, fontFamily: "'Oswald', sans-serif" }}>
        {value}
      </div>
    </div>
  );
}
