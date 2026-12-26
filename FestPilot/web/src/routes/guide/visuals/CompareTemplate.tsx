/**
 * CompareTemplate — a11y patched candidate.
 * Changes: role="table"/row/cell, aria-label on icons, lang on bilingual text.
 * Candidate: replace web/src/routes/guide/visuals/CompareTemplate.tsx
 */
import type { ComparePayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: ComparePayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function CompareTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual compare-template" role="table" aria-label={lang === "pt" ? "Comparação de opções" : "Options comparison"}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }} role="rowgroup">
        {data.options.map((opt, i) => (
          <div key={i} className="glass" role="row" aria-label={t(opt.name, lang)} style={{ borderRadius: 12, padding: 14, borderTop: `3px solid ${opt.color ?? "var(--accent)"}`, textAlign: "center" }}>
            <span className="ms" aria-hidden="true" style={{ fontSize: 28, color: opt.color ?? "var(--accent)", display: "block", marginBottom: 6 }}>{opt.icon}</span>
            <div role="cell" style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }} lang={lang}>{t(opt.name, lang)}</div>
            {opt.headline && (
              <div role="cell" style={{ fontSize: 20, fontWeight: 800, color: opt.color ?? "var(--accent)", fontFamily: "'Oswald', sans-serif", margin: "6px 0" }} lang={lang}>{t(opt.headline, lang)}</div>
            )}
            {opt.subtitle && <div role="cell" style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.3 }} lang={lang}>{t(opt.subtitle, lang)}</div>}
            {opt.features.length > 0 && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }} role="cell">
                {opt.features.map((feat, j) => (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      className="ms"
                      role="img"
                      aria-label={feat.included ? (lang === "pt" ? "incluído" : "included") : (lang === "pt" ? "não incluído" : "not included")}
                      style={{ fontSize: 14, color: !feat.included ? "var(--muted)" : feat.accent ? "var(--accent)" : "#2db6a6" }}
                    >
                      {feat.included ? "check" : "close"}
                    </span>
                    <span style={{ fontSize: 12, color: feat.included ? "var(--ink)" : "var(--muted)" }} lang={lang}>{t(feat.text, lang)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {data.chips && data.chips.length > 0 && (
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }} role="list" aria-label={lang === "pt" ? "Informações adicionais" : "Additional info"}>
          {data.chips.map((chip, i) => (
            <div key={i} role="listitem" style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--muted)", padding: "6px 10px", borderRadius: 20, background: "var(--glass)" }}>
              <span className="ms" aria-hidden="true" style={{ fontSize: 14 }}>{chip.icon}</span>
              <span lang={lang}>{t(chip.text, lang)}</span>
            </div>
          ))}
        </div>
      )}
      {data.note && (
        <aside className="glass" style={{ padding: "12px 14px", borderRadius: 10, marginTop: 10, borderLeft: "3px solid var(--accent)" }}>
          <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, fontStyle: "italic" }} lang={lang}>{t(data.note, lang)}</p>
        </aside>
      )}
    </div>
  );
}
