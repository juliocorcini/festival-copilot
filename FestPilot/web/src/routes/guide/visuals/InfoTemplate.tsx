/**
 * Info template renderer — info blocks with icon + heading + text.
 * Candidate file: web/src/routes/guide/visuals/InfoTemplate.tsx
 *
 * Covers patterns from: AtmGuide, VisaCheck, PaymentMethods.
 * Flexible info blocks with optional color accent per block.
 */
import type { InfoPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: InfoPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function InfoTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual info-template">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.blocks.map((block, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: "3px solid var(--accent)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="ms" style={{ fontSize: 22, color: "var(--accent)" }}>{block.icon}</span>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                {t(block.heading, lang)}
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, paddingLeft: 30 }}>
              {t(block.text, lang)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
