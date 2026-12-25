/**
 * Schematic map of Brazilian states for the "location" article.
 *
 * Shows Brazil divided into states with SP highlighted, then zooms into
 * the SP → Itu → Parque Maeda path. NOT a geographic map — purely
 * schematic/diagrammatic. Clearly labeled as such.
 *
 * Visual reference: PDF page 11.
 */
import { useState } from "react";

interface Props {
  lang: "en" | "pt";
}

export function BrazilSchematicMap({ lang }: Props): JSX.Element {
  const [showZoom, setShowZoom] = useState(false);

  return (
    <div className="guide-visual brazil-map" data-testid="guide-visual-location-map">
      {/* Toggle between overview and zoom */}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button
          className={`btn btn-ghost${!showZoom ? " btn-active" : ""}`}
          onClick={() => setShowZoom(false)}
          style={tabBtnStyle(!showZoom)}
        >
          {lang === "pt" ? "Brasil" : "Brazil"}
        </button>
        <button
          className={`btn btn-ghost${showZoom ? " btn-active" : ""}`}
          onClick={() => setShowZoom(true)}
          style={tabBtnStyle(showZoom)}
        >
          {lang === "pt" ? "São Paulo → Itu" : "São Paulo → Itu"}
        </button>
      </div>

      <div
        className="glass"
        style={{ borderRadius: 14, padding: 16, overflow: "hidden" }}
      >
        {showZoom ? <SPZoomView lang={lang} /> : <BrazilOverview lang={lang} />}
      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Mapa esquemático, não geográfico. Posições aproximadas."
          : "Schematic map, not geographic. Approximate positions."}
      </p>

      {/* Action: open in Maps */}
      <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <a
          href="https://maps.google.com/maps?q=Parque+Maeda+Itu+SP+Brazil"
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-ghost"
          style={{ fontSize: 13, padding: "10px 16px", minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <span className="ms" style={{ fontSize: 18 }}>map</span>
          {lang === "pt" ? "Abrir no Maps" : "Open in Maps"}
          <span style={{ fontSize: 12 }}>↗</span>
        </a>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Brazil overview — state grid diagram
// ---------------------------------------------------------------------------

// Approximate grid layout of Brazilian states (5 rows)
// Each state: [abbreviation, column, row, isSP]
const STATES: [string, number, number, boolean][] = [
  // Row 0 (north)
  ["RR", 2, 0, false], ["AP", 4, 0, false],
  // Row 1
  ["AM", 1, 1, false], ["PA", 3, 1, false], ["MA", 5, 1, false], ["PI", 6, 1, false],
  ["CE", 7, 1, false], ["RN", 8, 1, false],
  // Row 2
  ["AC", 0, 2, false], ["RO", 1, 2, false], ["MT", 2, 2, false], ["TO", 4, 2, false],
  ["PB", 8, 2, false], ["PE", 7, 2, false], ["BA", 6, 2, false],
  // Row 3
  ["GO", 3, 3, false], ["DF", 4, 3, false],
  ["AL", 8, 3, false], ["SE", 7, 3, false],
  ["MS", 2, 3, false], ["MG", 5, 3, false], ["ES", 6, 3, false],
  // Row 4
  ["SP", 4, 4, true], ["RJ", 5, 4, false],
  ["PR", 3, 4, false],
  ["SC", 3, 5, false],
  ["RS", 2, 5, false],
];

const CELL = 36;
const PAD = 4;

function BrazilOverview({ lang }: { lang: "en" | "pt" }): JSX.Element {
  const maxCol = Math.max(...STATES.map(([, c]) => c));
  const maxRow = Math.max(...STATES.map(([, , r]) => r));
  const w = (maxCol + 1) * (CELL + PAD) + PAD + 60; // extra for "Itu, SP" label right of SP
  const h = (maxRow + 1) * (CELL + PAD) + PAD + 10;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      style={{ display: "block", maxWidth: 360 }}
      role="img"
      aria-label={lang === "pt" ? "Mapa esquemático dos estados do Brasil com SP destacado" : "Schematic map of Brazilian states with SP highlighted"}
    >
      {STATES.map(([abbr, col, row, isSP]) => {
        const x = PAD + col * (CELL + PAD);
        const y = PAD + row * (CELL + PAD);
        return (
          <g key={abbr}>
            <rect
              x={x}
              y={y}
              width={CELL}
              height={CELL}
              rx={6}
              fill={isSP ? "var(--accent)" : "var(--glass)"}
              stroke={isSP ? "var(--accent)" : "var(--border)"}
              strokeWidth={isSP ? 2 : 1}
            />
            <text
              x={x + CELL / 2}
              y={y + CELL / 2 + 1}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isSP ? "var(--bg)" : "var(--muted)"}
              fontSize={isSP ? 12 : 10}
              fontWeight={isSP ? 800 : 500}
              fontFamily="'Albert Sans', system-ui, sans-serif"
            >
              {abbr}
            </text>
          </g>
        );
      })}
      {/* Arrow pointing to SP — positioned to the right to avoid RS/SC overlap */}
      <line
        x1={PAD + 4 * (CELL + PAD) + CELL}
        y1={PAD + 4 * (CELL + PAD) + CELL / 2}
        x2={PAD + 4 * (CELL + PAD) + CELL + 16}
        y2={PAD + 4 * (CELL + PAD) + CELL / 2}
        stroke="var(--accent)"
        strokeWidth={1.5}
      />
      <text
        x={PAD + 4 * (CELL + PAD) + CELL + 20}
        y={PAD + 4 * (CELL + PAD) + CELL / 2 + 1}
        textAnchor="start"
        dominantBaseline="central"
        fill="var(--accent)"
        fontSize={11}
        fontWeight={700}
        fontFamily="'Albert Sans', system-ui, sans-serif"
      >
        Itu, SP
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// SP zoom — São Paulo → Itu path
// ---------------------------------------------------------------------------

function SPZoomView({ lang }: { lang: "en" | "pt" }): JSX.Element {
  const nodes = [
    { id: "sp-capital", label: "São Paulo", x: 60, y: 40, main: false },
    { id: "campinas", label: "Campinas", x: 220, y: 30, main: false },
    { id: "itu", label: "Itu", x: 170, y: 90, main: true },
    { id: "maeda", label: "Parque Maeda", x: 170, y: 130, main: true },
  ];

  const edges = [
    { from: "sp-capital", to: "itu", label: "" },
    { from: "campinas", to: "itu", label: "" },
    { from: "itu", to: "maeda", label: "" },
  ];

  const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));

  return (
    <div>
      <svg
        viewBox="0 0 300 160"
        width="100%"
        style={{ display: "block", maxWidth: 360 }}
        role="img"
        aria-label={lang === "pt" ? "Diagrama esquemático: São Paulo, Campinas e Itu" : "Schematic diagram: São Paulo, Campinas and Itu"}
      >
        {/* Edges */}
        {edges.map((e) => {
          const from = nodeMap[e.from];
          const to = nodeMap[e.to];
          const mx = (from.x + to.x) / 2;
          const my = (from.y + to.y) / 2;
          return (
            <g key={`${e.from}-${e.to}`}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--border)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              {e.label && (
                <text
                  x={mx}
                  y={my - 6}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize={10}
                  fontFamily="'Albert Sans', system-ui, sans-serif"
                >
                  {e.label}
                </text>
              )}
            </g>
          );
        })}
        {/* Nodes */}
        {nodes.map((n) => (
          <g key={n.id}>
            <circle
              cx={n.x}
              cy={n.y}
              r={n.main ? 10 : 7}
              fill={n.main ? "var(--accent)" : "var(--glass)"}
              stroke={n.main ? "var(--accent)" : "var(--muted)"}
              strokeWidth={n.main ? 2 : 1}
            />
            <text
              x={n.x}
              y={n.y + (n.main ? 22 : 18)}
              textAnchor="middle"
              fill={n.main ? "var(--accent)" : "var(--ink)"}
              fontSize={n.main ? 12 : 11}
              fontWeight={n.main ? 700 : 500}
              fontFamily="'Albert Sans', system-ui, sans-serif"
            >
              {n.label}
            </text>
          </g>
        ))}
      </svg>

      {/* Reading an address */}
      <div className="glass" style={{ padding: 12, borderRadius: 10, marginTop: 12, borderLeft: "3px solid var(--accent)" }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>
          {lang === "pt" ? "Lendo um endereço" : "Reading an address"}
        </div>
        <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          {lang === "pt"
            ? 'Em "Itu, SP", Itu é a cidade. SP é o estado.'
            : 'In "Itu, SP", Itu is the city. SP is the state.'}
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function tabBtnStyle(active: boolean): React.CSSProperties {
  return {
    fontSize: 12,
    padding: "8px 14px",
    minHeight: 44,
    borderRadius: 10,
    background: active ? "var(--glass)" : "transparent",
    border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
    color: active ? "var(--accent)" : "var(--muted)",
    fontWeight: active ? 700 : 500,
  };
}
