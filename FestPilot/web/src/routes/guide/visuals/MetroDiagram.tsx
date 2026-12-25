/**
 * São Paulo rail network schematic diagram.
 *
 * Used by gru-paulista (GRU → Paulista) and luz-transfer (Luz connections).
 * Shows metro/train lines with official colors, stations as dots, and
 * transfer points as interchange circles. Highlights the recommended route.
 *
 * Station registry is shared — each physical station has ONE entry.
 * Lines reference station IDs, and transfers are detected automatically.
 *
 * Visual reference: PDF pages 24-25.
 */
import { useMemo } from "react";

// ---------------------------------------------------------------------------
// Station registry — one entry per physical station
// ---------------------------------------------------------------------------

interface StationDef {
  name: string;
  x: number;
  y: number;
}

/** All physical stations with schematic positions. */
const STATIONS: Record<string, StationDef> = {
  gru:          { name: "GRU Airport",     x: 60,  y: 15  },
  tucuruvi:     { name: "Tucuruvi",        x: 120, y: 15  },
  "port-tiete": { name: "Port.-Tietê",    x: 120, y: 55  },
  luz:          { name: "Luz",             x: 120, y: 100 },
  republica:    { name: "República",       x: 120, y: 135 },
  se:           { name: "Sé",              x: 120, y: 165 },
  liberdade:    { name: "Liberdade",       x: 120, y: 195 },
  paraiso:      { name: "Paraíso",         x: 120, y: 230 },
  jabaquara:    { name: "Jabaquara",       x: 120, y: 285 },
  paulista:     { name: "Paulista",        x: 55,  y: 160 },
  "oscar-f":    { name: "Oscar Freire",    x: 40,  y: 180 },
  fradique:     { name: "Fradique C.",     x: 30,  y: 200 },
  "faria-lima": { name: "Faria Lima",      x: 20,  y: 220 },
  pinheiros:    { name: "Pinheiros",       x: 10,  y: 245 },
  "v-sonia":    { name: "Vila Sônia",      x: 5,   y: 270 },
  consolacao:   { name: "Consolação",      x: 55,  y: 230 },
  "v-madalena": { name: "Vila Madalena",   x: 15,  y: 230 },
  trianon:      { name: "Trianon-MASP",    x: 155, y: 230 },
  "v-prudente": { name: "Vila Prudente",   x: 210, y: 230 },
  osasco:       { name: "Osasco",          x: 5,   y: 190 },
};

// ---------------------------------------------------------------------------
// Line definitions (official colors from SP Metro/CPTM)
// ---------------------------------------------------------------------------

interface LineDef {
  id: string;
  name: string;
  namePt: string;
  color: string;
  stationIds: string[];
  dashed?: boolean; // Airport connection (not regular metro)
}

const LINES: LineDef[] = [
  {
    id: "exp",
    name: "Airport Express",
    namePt: "Expresso Aeroporto",
    color: "#006633",
    stationIds: ["gru", "luz"],
    dashed: true,
  },
  {
    id: "L1",
    name: "Line 1 Blue",
    namePt: "Linha 1 Azul",
    color: "#0455A1",
    stationIds: ["tucuruvi", "port-tiete", "luz", "republica", "se", "liberdade", "paraiso", "jabaquara"],
  },
  {
    id: "L2",
    name: "Line 2 Green",
    namePt: "Linha 2 Verde",
    color: "#007E5E",
    stationIds: ["v-madalena", "consolacao", "trianon", "paraiso", "v-prudente"],
  },
  {
    id: "L4",
    name: "Line 4 Yellow",
    namePt: "Linha 4 Amarela",
    color: "#FFD700",
    stationIds: ["luz", "republica", "paulista", "oscar-f", "fradique", "faria-lima", "pinheiros", "v-sonia"],
  },
  {
    id: "L9",
    name: "Line 9 Emerald",
    namePt: "Linha 9 Esmeralda",
    color: "#00A88F",
    stationIds: ["osasco", "pinheiros"],
  },
];

// ---------------------------------------------------------------------------
// Route highlight definitions
// ---------------------------------------------------------------------------

export type RouteType = "gru-paulista" | "luz-transfer" | "none";

interface RouteHighlight {
  /** Station IDs forming the highlighted path, in order. */
  path: string[];
  description: string;
  descriptionPt: string;
}

const ROUTES: Record<string, RouteHighlight> = {
  "gru-paulista": {
    path: ["gru", "luz", "republica", "paulista"],
    description: "GRU → Airport Express → Luz → Line 4 Yellow → Paulista",
    descriptionPt: "GRU → Expresso Aeroporto → Luz → Linha 4 Amarela → Paulista",
  },
  "luz-transfer": {
    path: ["gru", "port-tiete", "luz", "republica", "paulista"],
    description: "Transfer at Luz: Express ↔ Line 1 Blue ↔ Line 4 Yellow",
    descriptionPt: "Baldeação na Luz: Expresso ↔ Linha 1 Azul ↔ Linha 4 Amarela",
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface Edge {
  fromId: string;
  toId: string;
  lineId: string;
  color: string;
  dashed: boolean;
}

/** Detect which station IDs appear on more than one line. */
function findTransferStations(lines: LineDef[]): Set<string> {
  const counts = new Map<string, number>();
  for (const line of lines) {
    for (const sid of line.stationIds) {
      counts.set(sid, (counts.get(sid) ?? 0) + 1);
    }
  }
  const transfers = new Set<string>();
  counts.forEach((count, sid) => {
    if (count > 1) transfers.add(sid);
  });
  return transfers;
}

/** Determine if a station label should go left instead of right. */
function labelGoesLeft(x: number, maxX: number): boolean {
  return x > maxX * 0.65;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  route: RouteType;
  lang: "en" | "pt";
}

export function MetroDiagram({ route, lang }: Props): JSX.Element {
  const highlight = route !== "none" ? ROUTES[route] : undefined;
  const highlightSet = useMemo(() => new Set(highlight?.path ?? []), [highlight]);

  // Build edges (from→to per line segment)
  const edges = useMemo<Edge[]>(() => {
    const result: Edge[] = [];
    for (const line of LINES) {
      for (let i = 1; i < line.stationIds.length; i++) {
        result.push({
          fromId: line.stationIds[i - 1],
          toId: line.stationIds[i],
          lineId: line.id,
          color: line.color,
          dashed: !!line.dashed,
        });
      }
    }
    return result;
  }, []);

  // Transfer stations
  const transfers = useMemo(() => findTransferStations(LINES), []);

  // SVG dimensions (scaled)
  const SCALE = 1.5;
  const PAD = 24;
  const allX = Object.values(STATIONS).map((s) => s.x);
  const allY = Object.values(STATIONS).map((s) => s.y);
  const maxRawX = Math.max(...allX);
  const svgW = maxRawX * SCALE + PAD * 2 + 80; // extra for labels
  const svgH = Math.max(...allY) * SCALE + PAD * 2 + 20;

  return (
    <div className="guide-visual metro-diagram" data-testid="guide-visual-metro">
      {/* Route description */}
      {highlight && (
        <div
          className="glass"
          style={{ padding: "12px 14px", borderRadius: 10, marginBottom: 12, borderLeft: "3px solid var(--accent)" }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>
            {lang === "pt" ? highlight.descriptionPt : highlight.description}
          </span>
        </div>
      )}

      {/* Diagram */}
      <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", borderRadius: 10 }}>
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          width="100%"
          style={{ display: "block", minWidth: 320, maxWidth: 540 }}
          role="img"
          aria-label={
            lang === "pt"
              ? "Diagrama esquemático do metrô de São Paulo"
              : "São Paulo metro schematic diagram"
          }
        >
          {/* Line edges */}
          {edges.map((e, i) => {
            const from = STATIONS[e.fromId];
            const to = STATIONS[e.toId];
            if (!from || !to) return null;

            const x1 = from.x * SCALE + PAD;
            const y1 = from.y * SCALE + PAD;
            const x2 = to.x * SCALE + PAD;
            const y2 = to.y * SCALE + PAD;

            const isHL = highlightSet.has(e.fromId) && highlightSet.has(e.toId);

            return (
              <line
                key={`${e.lineId}-${i}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={e.color}
                strokeWidth={isHL ? 5 : 3}
                strokeLinecap="round"
                strokeDasharray={e.dashed ? "8 5" : undefined}
                opacity={isHL ? 1 : 0.45}
              />
            );
          })}

          {/* Station dots + labels */}
          {Object.entries(STATIONS).map(([sid, s]) => {
            const cx = s.x * SCALE + PAD;
            const cy = s.y * SCALE + PAD;
            const isHL = highlightSet.has(sid);
            const isTransfer = transfers.has(sid);
            const r = isTransfer ? 7 : 5;
            const goLeft = labelGoesLeft(s.x, maxRawX);

            return (
              <g key={sid}>
                {/* Transfer: outer ring */}
                {isTransfer && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + 3}
                    fill="var(--bg)"
                    stroke={isHL ? "var(--accent)" : "var(--ink)"}
                    strokeWidth={1.5}
                  />
                )}
                {/* Station dot */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={isHL ? "var(--accent)" : "var(--ink)"}
                  stroke={isHL ? "var(--accent)" : "var(--bg)"}
                  strokeWidth={2}
                />
                {/* Label */}
                <text
                  x={goLeft ? cx - 10 : cx + 10}
                  y={cy + 1}
                  dominantBaseline="central"
                  textAnchor={goLeft ? "end" : "start"}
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
      <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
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
                width: 14,
                height: 4,
                borderRadius: 2,
                background: line.color,
                display: "inline-block",
                borderTop: line.dashed ? "2px dashed" : undefined,
                borderColor: line.dashed ? line.color : undefined,
              }}
            />
            {lang === "pt" ? line.namePt : line.name}
          </div>
        ))}
      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Diagrama esquemático. Consulte o mapa oficial do Metrô/CPTM para posições e horários."
          : "Schematic diagram. Check the official Metro/CPTM map for positions and schedules."}
      </p>
    </div>
  );
}
