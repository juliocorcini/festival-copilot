/**
 * StepsTemplate — a11y patched candidate.
 * Changes: semantic <ol>/<li>, aria-label on steps, lang on bilingual text.
 * Candidate: replace web/src/routes/guide/visuals/StepsTemplate.tsx
 */
import type { StepsPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: StepsPayload; lang: "en" | "pt" }
function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function StepsTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual steps-template">
      <ol style={{ display: "flex", flexDirection: "column", gap: 0, listStyle: "none", padding: 0, margin: 0 }} aria-label={lang === "pt" ? "Passo a passo" : "Step by step"}>
        {data.steps.map((step, i) => (
          <li key={i} aria-label={`${lang === "pt" ? "Passo" : "Step"} ${i + 1}: ${t(step.heading, lang)}`} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }} aria-hidden="true">
              <div style={{ width: 32, height: 32, borderRadius: "50%", background: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--bg)", fontSize: 14, fontWeight: 800, fontFamily: "'Oswald', sans-serif" }}>
                {i + 1}
              </div>
              {i < data.steps.length - 1 && <div style={{ width: 2, height: 24, background: "var(--border)", borderRadius: 1 }} />}
            </div>
            <div style={{ paddingBottom: i < data.steps.length - 1 ? 12 : 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span className="ms" aria-hidden="true" style={{ fontSize: 16, color: "var(--accent)" }}>{step.icon}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }} lang={lang}>{t(step.heading, lang)}</span>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }} lang={lang}>{t(step.text, lang)}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
