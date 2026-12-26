/**
 * TipsTemplate — a11y patched candidate.
 * Changes: role="list"/listitem, aria-label with priority, lang on text.
 * Candidate: replace web/src/routes/guide/visuals/TipsTemplate.tsx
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
      <ul role="list" aria-label={lang === "pt" ? "Lista de dicas" : "Tips list"} style={{ display: "flex", flexDirection: "column", gap: 10, listStyle: "none", padding: 0, margin: 0 }}>
        {data.tips.map((tip, i) => {
          const color = LEVEL_COLORS[tip.level] ?? "var(--accent)";
          const levelLabel = LEVEL_LABELS[tip.level];
          const levelText = levelLabel ? t(levelLabel, lang) : "";
          return (
            <li
              key={i}
              role="listitem"
              aria-label={`${levelText}: ${t(tip.heading, lang)}`}
              className="glass"
              style={{
                borderRadius: 12,
                padding: "12px 14px",
                borderLeft: `3px solid ${color}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span className="ms" aria-hidden="true" style={{ fontSize: 20, color }}>{tip.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }} lang={lang}>
                    {t(tip.heading, lang)}
                  </div>
                </div>
                {levelLabel && (
                  <span
                    aria-label={levelText}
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
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, paddingLeft: 28 }} lang={lang}>
                {t(tip.text, lang)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
