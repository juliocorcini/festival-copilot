/**
 * Tips template renderer — data-driven priority-tagged tips.
 * Candidate file: web/src/routes/guide/visuals/TipsTemplate.tsx
 *
 * Covers patterns from: SafetyTips, HealthTips.
 * Tips are colored by priority level (high=red, medium=accent, low=green).
 */
import type { TipsPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: TipsPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

const LEVEL_COLORS: Record<string, string> = {
  high: "#e74c3c",
  medium: "var(--accent)",
  low: "#2db6a6",
};

const LEVEL_LABELS: Record<string, { en: string; pt: string }> = {
  high: { en: "Important", pt: "Importante" },
  medium: { en: "Tip", pt: "Dica" },
  low: { en: "Nice to know", pt: "Bom saber" },
};

export function TipsTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual tips-template">
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {data.tips.map((tip, i) => {
          const color = LEVEL_COLORS[tip.level] ?? "var(--accent)";
          const levelLabel = LEVEL_LABELS[tip.level];
          return (
            <div
              key={i}
              className="glass"
              style={{
                borderRadius: 12,
                padding: "12px 14px",
                borderLeft: `3px solid ${color}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span className="ms" style={{ fontSize: 20, color }}>{tip.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                    {t(tip.heading, lang)}
                  </div>
                </div>
                {levelLabel && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color,
                      padding: "2px 8px",
                      borderRadius: 10,
                      border: `1px solid ${color}`,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      flexShrink: 0,
                    }}
                  >
                    {t(levelLabel, lang)}
                  </span>
                )}
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, paddingLeft: 28 }}>
                {t(tip.text, lang)}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
