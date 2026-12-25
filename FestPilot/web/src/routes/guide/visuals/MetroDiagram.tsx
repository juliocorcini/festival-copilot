/**
 * São Paulo rail network schematic diagram.
 *
 * Used by gru-paulista (GRU → Paulista) and luz-transfer (Luz connections).
 * Shows metro/train lines with official colors, stations as dots, and
 * transfer points as interchange circles. Highlights the recommended route.
 *
 * Visual reference: PDF pages 24-25.
 */
import { useMemo } from "react";

// ---------------------------------------------------------------------------
// Line definitions (official colors from SP Metro/CPTM)
// ---------------------------------------------------------------------------

interface Line {
  id: string;
  name: string;
  namePt: string;
  color: string;
  stations: Station[];
}

interface Station {
  id: string;
  name: string;
  x: number;
  y: number;
  transfer?: string[]; // line IDs this station connects to
}

// Simplified schematic positions for a vertical/horizontal diagram
const LINES: Line[] = [
  {
    id: "exp",
    name: "Airport Express",
    namePt: "Expresso Aeroporto",
    color: "#006633",
    stations: [
      { id: "gru", name: "GRU Airport", x: 20, y: 20 },
      { id: "luz-exp", name: "Luz", x: 20, y: 180, transfer: ["L1", "L4"] },
    ],
  },
  {
    id: "L1",
    name: "Line 1 Blue",
    namePt: "Linha 1 Azul",
    color: "#0455A1",
    stations: [
      { id: "tucuruvi", name: "Tucuruvi", x: 100, y: 20 },
      { id: "port-tiete", name: "Port.-Tietê", x: 100, y: 60 },
      { id: "luz-l1", name: "Luz", x: 100, y: 100, transfer: ["exp", "L4"] },
      { id: "republica", name: "República", x: 100, y: 130, transfer: ["L3"] },
      { id: "se", name: "Sé", x: 100, y: 160, transfer: ["L3"] },
      { id: "liberdade", name: "Liberdade", x: 100, y: 190 },
      { id: "paraiso", name: "Paraíso", x: 100, y: 220, transfer: ["L2"] },
      { id: "jabaquara", name: "Jabaquara", x: 100, y: 280 },
    ],
  },
  {
    id: "L2",
    name: "Line 2 Green",
    namePt: "Linha 2 Verde",
    color: "#007E5E",
    stations: [
      { id: "v-madalena", name: "Vila Madalena", x: 20, y: 240 },
      { id: "consolacao", name: "Consolação", x: 60, y: 220, transfer: ["L4-con"] },
      { id: "trianon", name: "Trianon-MASP", x: 80, y: 220 },
      { id: "paraiso-l2", name: "Paraíso", x: 100, y: 220, transfer: ["L1"] },
      { id: "ch-klabin", name: "Ch. Klabin", x: 140, y: 220, transfer: ["L5"] },
      { id: "v-prudente", name: "Vila Prudente", x: 200, y: 220 },
    ],
  },
  {
    id: "L4",
    name: "Line 4 Yellow",
    namePt: "Linha 4 Amarela",
    color: "#FFD700",
    stations: [
      { id: "luz-l4", name: "Luz", x: 100, y: 100, transfer: ["L1", "exp"] },
      { id: "republica-l4", name: "República", x: 100, y: 130, transfer: ["L1"] },
      { id: "paulista", name: "Paulista", x: 60, y: 160 },
      { id: "oscar-freire", name: "Oscar Freire", x: 40, y: 170 },
      { id: "fradique", name: "Fradique C.", x: 30, y: 185 },
      { id: "faria-lima", name: "Faria Lima", x: 20, y: 200 },
      { id: "pinheiros", name: "Pinheiros", x: 10, y: 215, transfer: ["L9"] },
      { id: "v-sonia", name: "Vila Sônia", x: 0, y: 250 },
    ],
  },
  {
    id: "L9",
    name: "Line 9 Emerald",
    namePt: "Linha 9 Esmeralda",
    color: "#00A88F",
    stations: [
      { id: "osasco", name: "Osasco", x: 0, y: 170 },
      { id: "pinheiros-l9", name: "Pinheiros", x: 10, y: 215, transfer: ["L4"] },
      { id: "berrini", name: "Berrini", x: 20, y: 260 },
      { id: "varginha", name: "Varginha", x: 40, y: 300 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Route highlight definitions
// ---------------------------------------------------------------------------

export type RouteType = "gru-paulista" | "luz-transfer" | "none";

interface RouteHighlight {
  stationIds: string[];
  description: string;
  descriptionPt: string;
}

const ROUTES: Record<string, RouteHighlight> = {
  "gru-paulista": {
    stationIds: ["gru", "luz-exp", "luz-l4", "paulista"],
    description: "GRU → Airport Express → Luz → Line 4 Yellow → Paulista",
    descriptionPt: "GRU → Expresso Aeroporto → Luz → Linha 4 Amarela → Paulista",
  },
  "luz-transfer": {
    stationIds: ["luz-exp", "luz-l1", "luz-l4"],
    description: "Transfer at Luz: Express ↔ Line 1 ↔ Line 4",
    descriptionPt: "Baldeação na Luz: Expresso ↔ Linha 1 ↔ Linha 4",
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  route: RouteType;
  lang: "en" | "pt";
}

export function MetroDiagram({ route, lang }: Props): JSX.Element {
  const highlight = route !== "none" ? ROUTES[route] : undefined;
  const highlightIds = useMemo(() => new Set(highlight?.stationIds ?? []), [highlight]);

  // Build all unique stations and edges
  const { allStations, edges } = useMemo(() => {
    const stns: Station[] = [];
    const edgs: { from: Station; to: Station; lineId: string; color: string }[] = [];

    for (const line of LINES) {
      for (let i = 0; i < line.stations.length; i++) {
        const s = line.stations[i];
        if (!stns.find((x) => x.id === s.id)) {
          stns.push(s);
        }
        if (i > 0) {
          edgs.push({
            from: line.stations[i - 1],
            to: s,
            lineId: line.id,
            color: line.color,
          });
        }
      }
    }
    return { allStations: stns, edges: edgs };
  }, []);

  // Scale to fit
  const PAD = 20;
  const SCALE = 1.6;
  const maxX = Math.max(...allStations.map((s) => s.x)) * SCALE + PAD * 2;
  const maxY = Math.max(...allStations.map((s) => s.y)) * SCALE + PAD * 2 + 30;

  return (
    <div className="guide-visual metro-diagram" data-testid="guide-visual-metro">
      {/* Route description */}
      {highlight && (
        <div
          className="glass"
          style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 12, borderLeft: "3px solid var(--accent)" }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>
            {lang === "pt" ? highlight.descriptionPt : highlight.description}
          </span>
        </div>
      )}

      {/* Diagram */}
      <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", borderRadius: 10 }}>
        <svg
          viewBox={`0 0 ${maxX} ${maxY}`}
          width="100%"
          style={{ display: "block", minWidth: 320, maxWidth: 500 }}
          role="img"
          aria-label={lang === "pt" ? "Diagrama esquemático do metrô de São Paulo" : "São Paulo metro schematic diagram"}
        >
          {/* Line edges */}
          {edges.map((e, i) => {
            const x1 = e.from.x * SCALE + PAD;
            const y1 = e.from.y * SCALE + PAD;
            const x2 = e.to.x * SCALE + PAD;
            const y2 = e.to.y * SCALE + PAD;
            const isHighlighted = highlightIds.has(e.from.id) && highlightIds.has(e.to.id);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={e.color}
                strokeWidth={isHighlighted ? 5 : 3}
                strokeLinecap="round"
                opacity={isHighlighted ? 1 : 0.5}
              />
            );
          })}

          {/* Station dots */}
          {allStations.map((s) => {
            const cx = s.x * SCALE + PAD;
            const cy = s.y * SCALE + PAD;
            const isHL = highlightIds.has(s.id);
            const isTransfer = s.transfer && s.transfer.length > 0;
            const r = isTransfer ? 7 : 5;

            return (
              <g key={s.id}>
                {/* Transfer stations get a double circle */}
                {isTransfer && (
                  <circle cx={cx} cy={cy} r={r + 2} fill="var(--bg)" stroke="var(--ink)" strokeWidth={1.5} />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={isHL ? "var(--accent)" : "var(--ink)"}
                  stroke={isHL ? "var(--accent)" : "var(--bg)"}
                  strokeWidth={2}
                />
                {/* Station name */}
                <text
                  x={cx + 10}
                  y={cy + 1}
                  dominantBaseline="central"
                  fill={isHL ? "var(--accent)" : "var(--muted)"}
                  fontSize={isHL ? 10 : 9}
                  fontWeight={isHL ? 700 : 400}
                  fontFamily="'Albert Sans', system-ui, sans-serif"
                >
                  {s.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Line legend */}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {LINES.map((line) => (
          <div
            key={line.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 11,
              color: "var(--muted)",
            }}
          >
            <span
              style={{
                width: 12,
                height: 4,
                borderRadius: 2,
                background: line.color,
                display: "inline-block",
              }}
            />
            {lang === "pt" ? line.namePt : line.name}
          </div>
        ))}
      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Diagrama esquemático. Consulte o mapa oficial do metrô para posições exatas."
          : "Schematic diagram. Check the official metro map for exact positions."}
      </p>
    </div>
  );
}
