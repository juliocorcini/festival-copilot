/**
 * São Paulo rail route diagram for guide articles.
 *
 * Shows a clear linear route graphic (GRU→Luz→Paulista or Luz hub)
 * matching PDF p.24 style. Full network replaced by link to official map.
 *
 * Visual reference: PDF pages 24-25.
 */

export type RouteType = "gru-paulista" | "luz-transfer" | "none";

// ---------------------------------------------------------------------------
// Route step definitions
// ---------------------------------------------------------------------------

interface RouteStep {
  station: string;
  stationPt: string;
  line: string | null;
  linePt: string | null;
  color: string | null;
  icon?: string;
}

const GRU_PAULISTA_STEPS: RouteStep[] = [
  { station: "GRU Airport", stationPt: "Aeroporto GRU", line: "Airport Express", linePt: "Expresso Aeroporto", color: "#006633", icon: "flight" },
  { station: "Luz", stationPt: "Luz", line: "Line 4 Yellow", linePt: "Linha 4 Amarela", color: "#FFD700", icon: "transfer_within_a_station" },
  { station: "República", stationPt: "República", line: null, linePt: null, color: "#FFD700" },
  { station: "Paulista", stationPt: "Paulista", line: null, linePt: null, color: null, icon: "place" },
];

const LUZ_TRANSFER_STEPS: RouteStep[] = [
  { station: "Airport Express", stationPt: "Expresso Aeroporto", line: null, linePt: null, color: "#006633", icon: "flight" },
  { station: "Luz", stationPt: "Luz", line: null, linePt: null, color: null, icon: "transfer_within_a_station" },
  { station: "Line 1 Blue", stationPt: "Linha 1 Azul", line: null, linePt: null, color: "#0455A1", icon: "subway" },
  { station: "Line 4 Yellow", stationPt: "Linha 4 Amarela", line: null, linePt: null, color: "#FFD700", icon: "subway" },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  route: RouteType;
  lang: "en" | "pt";
}

export function MetroDiagram({ route, lang }: Props): JSX.Element {
  const steps = route === "gru-paulista" ? GRU_PAULISTA_STEPS : LUZ_TRANSFER_STEPS;
  const isHub = route === "luz-transfer";

  return (
    <div className="guide-visual metro-diagram" data-testid="guide-visual-metro">
      {isHub ? (
        <HubDiagram steps={steps} lang={lang} />
      ) : (
        <LinearRoute steps={steps} lang={lang} />
      )}

      {/* Link to official map */}
      <a
        href="https://www.metro.sp.gov.br/pdf/mapa-da-rede-metro.pdf"
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-ghost"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          width: "100%",
          justifyContent: "center",
          padding: "10px 14px",
          minHeight: 44,
          marginTop: 12,
          fontSize: 12,
          color: "var(--muted)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          textDecoration: "none",
        }}
      >
        <span className="ms" style={{ fontSize: 16 }}>map</span>
        {lang === "pt" ? "Mapa oficial do Metrô/CPTM" : "Official Metro/CPTM map"}
        <span style={{ fontSize: 12 }}>↗</span>
      </a>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Diagrama esquemático. Consulte o mapa oficial para posições e horários."
          : "Schematic diagram. Check the official map for positions and schedules."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Linear route — primary visual (gru-paulista)
// ---------------------------------------------------------------------------

function LinearRoute({ steps, lang }: { steps: RouteStep[]; lang: "en" | "pt" }): JSX.Element {
  return (
    <div style={{ padding: "4px 0" }}>
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        return (
          <div key={i}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: step.color ?? "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {step.icon && (
                  <span className="ms" style={{ fontSize: 16, color: "#fff" }}>{step.icon}</span>
                )}
              </div>
              <span style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>
                {lang === "pt" ? step.stationPt : step.station}
              </span>
            </div>

            {!isLast && step.line && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "2px 0 2px 13px" }}>
                <div style={{ width: 3, height: 28, background: step.color ?? "var(--border)", borderRadius: 2, flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
                  {lang === "pt" ? step.linePt : step.line}
                </span>
              </div>
            )}

            {!isLast && !step.line && i < steps.length - 1 && (
              <div style={{ padding: "0 0 0 13px" }}>
                <div style={{ width: 3, height: 12, background: steps[i + 1].color ?? "var(--border)", borderRadius: 2 }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hub diagram — for luz-transfer
// ---------------------------------------------------------------------------

function HubDiagram({ steps, lang }: { steps: RouteStep[]; lang: "en" | "pt" }): JSX.Element {
  const hub = steps[1];
  const connections = [steps[0], steps[2], steps[3]];

  return (
    <div style={{ textAlign: "center", padding: "8px 0" }}>
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: "var(--accent)",
          margin: "0 auto 12px",
        }}
      >
        <span className="ms" style={{ fontSize: 28, color: "var(--bg)" }}>
          {hub.icon ?? "hub"}
        </span>
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 16 }}>
        {lang === "pt" ? hub.stationPt : hub.station}
      </div>

      <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
        {connections.map((conn, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              borderRadius: 10,
              borderLeft: `3px solid ${conn.color ?? "var(--border)"}`,
              minWidth: 90,
            }}
          >
            {conn.icon && (
              <span className="ms" style={{ fontSize: 18, color: conn.color ?? "var(--muted)" }}>
                {conn.icon}
              </span>
            )}
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
              {lang === "pt" ? conn.stationPt : conn.station}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
