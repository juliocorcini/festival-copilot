/**
 * Info template renderer — info blocks with icon + heading + text.
 * A11y-patched candidate (NOT production).
 *
 * Changes vs original:
 * 1. Semantic <ul> for block list
 * 2. <li> with role="listitem" for each block
 * 3. aria-hidden="true" on decorative icons
 * 4. <h3> for block headings (semantic hierarchy)
 * 5. lang attribute on bilingual text
 */
import type { InfoPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: InfoPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function InfoTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual info-template">
      <ul
        role="list"
        aria-label={lang === "pt" ? "Informações" : "Information"}
        style={{ display: "flex", flexDirection: "column", gap: 8, listStyle: "none", margin: 0, padding: 0 }}
      >
        {data.blocks.map((block, i) => (
          <li
            key={i}
            role="listitem"
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: "3px solid var(--accent)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span
                className="ms"
                style={{ fontSize: 22, color: "var(--accent)" }}
                aria-hidden="true"
              >
                {block.icon}
              </span>
              <h3
                style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: 0 }}
                lang={lang}
              >
                {t(block.heading, lang)}
              </h3>
            </div>
            <p
              style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5, paddingLeft: 30 }}
              lang={lang}
            >
              {t(block.text, lang)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
