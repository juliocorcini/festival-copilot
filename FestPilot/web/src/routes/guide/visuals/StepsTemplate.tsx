/**
 * Steps template renderer — data-driven numbered step-by-step.
 * Candidate file: web/src/routes/guide/visuals/StepsTemplate.tsx
 * Replaces 4 hardcoded components.
 */
import type { StepsPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: StepsPayload; lang: "en" | "pt" }
function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function StepsTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual steps-template">
      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
        {data.steps.map((step, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--bg)", fontSize: 14, fontWeight: 800, fontFamily: "'Oswald', sans-serif" }}>
                {i + 1}
              </div>
              {i < data.steps.length - 1 && <div style={{ width: 2, height: 24, background: "var(--border)", borderRadius: 1 }} />}
            </div>
            <div style={{ paddingBottom: i < data.steps.length - 1 ? 12 : 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span className="ms" style={{ fontSize: 16, color: "var(--accent)" }}>{step.icon}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{t(step.heading, lang)}</span>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>{t(step.text, lang)}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
