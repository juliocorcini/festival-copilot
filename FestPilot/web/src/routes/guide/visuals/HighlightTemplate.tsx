/**
 * Highlight template renderer — featured venue / event card.
 * Candidate file: web/src/routes/guide/visuals/HighlightTemplate.tsx
 *
 * Covers patterns from: GatheringHighlight, LarocHighlight.
 * Shows a featured item with icon, description, feature list, optional link/note.
 */
import type { HighlightPayload, BilingualText } from "../../../domain/guideTemplates";
import { safeHref } from "../../../domain/safeHref";

interface Props { data: HighlightPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function HighlightTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual highlight-template">
      <div
        className="glass"
        style={{
          borderRadius: 14,
          padding: "16px 14px",
          borderTop: "3px solid var(--accent)",
          textAlign: "center",
        }}
      >
        <span className="ms" style={{ fontSize: 32, color: "var(--accent)", display: "block", marginBottom: 6 }}>
          {data.icon}
        </span>
        <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 4 }}>
          {t(data.name, lang)}
        </div>
        <p style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.5, margin: "0 0 10px" }}>
          {t(data.description, lang)}
        </p>

        {data.features.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
            {data.features.map((feat, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="ms" style={{ fontSize: 18, color: "var(--accent)", flexShrink: 0 }}>check_circle</span>
                <span style={{ fontSize: 13, color: "var(--ink)" }}>{t(feat, lang)}</span>
              </div>
            ))}
          </div>
        )}

        {safeHref(data.link) && (
          <a
            href={safeHref(data.link)!}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              marginTop: 12,
              fontSize: 13,
              color: "var(--accent)",
              textDecoration: "none",
              fontWeight: 600,
              minHeight: 44,
            }}
          >
            <span className="ms" style={{ fontSize: 16 }}>open_in_new</span>
            {lang === "pt" ? "Acessar" : "Visit"}
          </a>
        )}
      </div>
    </div>
  );
}
