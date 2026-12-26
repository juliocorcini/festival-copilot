/**
 * Planner template renderer — destination / itinerary planner cards.
 * Candidate file: web/src/routes/guide/visuals/PlannerTemplate.tsx
 *
 * Covers patterns from: NortheastDestinations, FloripaPlanner, MeetupPlan.
 * Shows destinations/steps with colored borders, icons, and optional tags.
 */
import type { PlannerPayload, BilingualText } from "../../../domain/guideTemplates";

interface Props { data: PlannerPayload; lang: "en" | "pt" }

function t(bi: BilingualText, lang: "en" | "pt"): string { return lang === "pt" ? bi.pt : bi.en; }

const PALETTE = ["var(--accent)", "#2db6a6", "#3498db", "#e67e22", "#1abc9c", "#e74c3c", "#9b59b6", "#34495e"];

export function PlannerTemplate({ data, lang }: Props): JSX.Element {
  return (
    <div className="guide-visual planner-template">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.destinations.map((dest, i) => {
          const color = PALETTE[i % PALETTE.length];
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
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span className="ms" style={{ fontSize: 20, color }}>{dest.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                    {t(dest.name, lang)}
                  </div>
                </div>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 0 28px", lineHeight: 1.5 }}>
                {t(dest.description, lang)}
              </p>
              {dest.tags && dest.tags.length > 0 && (
                <div style={{ display: "flex", gap: 4, marginTop: 6, marginLeft: 28, flexWrap: "wrap" }}>
                  {dest.tags.map((tag, j) => (
                    <span
                      key={j}
                      style={{
                        fontSize: 10,
                        padding: "2px 8px",
                        borderRadius: 10,
                        background: "var(--glass)",
                        color: "var(--muted)",
                        textTransform: "uppercase",
                        letterSpacing: "0.03em",
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
