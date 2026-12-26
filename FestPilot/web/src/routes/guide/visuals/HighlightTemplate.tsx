/**
 * Highlight template renderer — featured venue / event card.
 * A11y-patched candidate (NOT production).
 *
 * Changes vs original:
 * 1. <article> wrapper for featured item
 * 2. aria-hidden="true" on decorative icons
 * 3. role="list" + role="listitem" for feature list
 * 4. aria-label with "opens in new tab" on external link
 * 5. lang attribute on bilingual text
 */
import type { HighlightPayload, BilingualText } from "../../../domain/guideTemplates";
import { safeHref } from "../../../domain/safeHref";

interface Props { data: HighlightPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function HighlightTemplate({ data, lang }: Props): JSX.Element {
  const linkHref = safeHref(data.link);
  return (
    <div className="guide-visual highlight-template">
      <article
        className="glass"
        aria-label={t(data.name, lang)}
        style={{
          borderRadius: 14,
          padding: "16px 14px",
          borderTop: "3px solid var(--accent)",
          textAlign: "center",
        }}
      >
        <span
          className="ms"
          style={{ fontSize: 32, color: "var(--accent)", display: "block", marginBottom: 6 }}
          aria-hidden="true"
        >
          {data.icon}
        </span>
        <div
          style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 4 }}
          lang={lang}
        >
          {t(data.name, lang)}
        </div>
        <p
          style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.5, margin: "0 0 10px" }}
          lang={lang}
        >
          {t(data.description, lang)}
        </p>

        {data.features.length > 0 && (
          <ul
            role="list"
            aria-label={lang === "pt" ? "Destaques" : "Features"}
            style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "left", listStyle: "none", margin: 0, padding: 0 }}
          >
            {data.features.map((feat, i) => (
              <li
                key={i}
                role="listitem"
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                <span
                  className="ms"
                  style={{ fontSize: 18, color: "var(--accent)", flexShrink: 0 }}
                  aria-hidden="true"
                >
                  check_circle
                </span>
                <span style={{ fontSize: 13, color: "var(--ink)" }} lang={lang}>
                  {t(feat, lang)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {linkHref && (
          <a
            href={linkHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t(data.name, lang)} — ${lang === "pt" ? "abre em nova aba" : "opens in new tab"}`}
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
            <span className="ms" style={{ fontSize: 16 }} aria-hidden="true">open_in_new</span>
            {lang === "pt" ? "Acessar" : "Visit"}
          </a>
        )}
      </article>
    </div>
  );
}
