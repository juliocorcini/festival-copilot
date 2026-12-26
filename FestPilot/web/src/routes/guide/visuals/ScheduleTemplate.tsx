/**
 * ScheduleTemplate — a11y patched candidate.
 * Changes: semantic <ol>/<li>, <time> elements, aria-label on highlighted entries.
 * Candidate: replace web/src/routes/guide/visuals/ScheduleTemplate.tsx
 */
import type { SchedulePayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: SchedulePayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

export function ScheduleTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual schedule-template">
      <ol style={{ display: "flex", flexDirection: "column", gap: 0, listStyle: "none", padding: 0, margin: 0 }} aria-label={lang === "pt" ? "Cronograma" : "Schedule"}>
        {data.entries.map((entry, i) => {
          const isHighlight = entry.highlight === true;
          const isLast = i === data.entries.length - 1;
          return (
            <li
              key={i}
              aria-label={`${t(entry.label, lang)}${entry.time ? ` — ${entry.time}` : ""}${isHighlight ? ` (${lang === "pt" ? "destaque" : "highlighted"})` : ""}`}
              style={{ display: "flex", alignItems: "flex-start", gap: 12 }}
            >
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, width: 32 }} aria-hidden="true">
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    background: isHighlight ? "#e74c3c" : "var(--accent)",
                    boxShadow: isHighlight ? "0 0 0 3px rgba(231,76,60,0.2)" : undefined,
                    flexShrink: 0,
                    marginTop: 4,
                  }}
                />
                {!isLast && (
                  <div style={{ width: 2, flex: 1, minHeight: 24, background: "var(--border)", borderRadius: 1 }} />
                )}
              </div>

              <div
                className={isHighlight ? "glass" : undefined}
                style={{
                  flex: 1,
                  paddingBottom: isLast ? 0 : 12,
                  padding: isHighlight ? "10px 14px" : undefined,
                  borderRadius: isHighlight ? 10 : undefined,
                  borderLeft: isHighlight ? "3px solid #e74c3c" : undefined,
                  marginBottom: isHighlight ? 4 : 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: isHighlight ? "#e74c3c" : "var(--ink)" }} lang={lang}>
                    {t(entry.label, lang)}
                  </span>
                  {entry.date && (
                    <time
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "var(--muted)",
                        fontFamily: "'Oswald', sans-serif",
                        letterSpacing: "0.03em",
                      }}
                    >
                      {entry.date}
                    </time>
                  )}
                </div>
                {(entry.time || entry.endTime) && (
                  <div style={{ fontSize: 20, fontWeight: 800, fontFamily: "'Oswald', sans-serif", color: isHighlight ? "#e74c3c" : "var(--accent)", margin: "2px 0" }}>
                    <time>{entry.time}</time>
                    {entry.endTime && <span style={{ fontSize: 14, color: "var(--muted)", fontWeight: 400 }}> → <time>{entry.endTime}</time></span>}
                  </div>
                )}
                {entry.description && (
                  <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0", lineHeight: 1.4 }} lang={lang}>
                    {t(entry.description, lang)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {data.footnote && (
        <aside className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 10, borderLeft: "3px solid var(--accent)" }}>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: 0, lineHeight: 1.4, fontStyle: "italic" }} lang={lang}>
            {t(data.footnote, lang)}
          </p>
        </aside>
      )}
    </div>
  );
}
