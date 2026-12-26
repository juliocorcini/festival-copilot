/**
 * BrazilSchematicMap — editorial SVG map of southeastern Brazil.
 *
 * Shows the festival region context: São Paulo, Campinas, Itu,
 * and airports (GRU, CGH, VCP). Parque Maeda shown when edition
 * confirms the venue.
 *
 * Design: editorial creme/green/teal style, NOT a real route map.
 * Coordinates derived from Natural Earth / IBGE approximate positions.
 * Lines between points are SCHEMATIC (not real roads/routes).
 *
 * Disclaimer: "Mapa ilustrativo — distâncias e rotas são aproximadas"
 */

// No external dependencies — pure SVG rendering from static data.

// ---------------------------------------------------------------------------
// Geographic data — approximate WGS84 positions, projected to SVG viewport
// ---------------------------------------------------------------------------

interface MapPoint {
  id: string;
  labelPt: string;
  labelEn: string;
  /** Approximate latitude (south is negative). */
  lat: number;
  /** Approximate longitude (west is negative). */
  lon: number;
  icon: "airport" | "city" | "venue" | "camp";
  /** Whether to always show or only on zoom. */
  priority: "high" | "low";
}

const POINTS: MapPoint[] = [
  // Cities
  { id: "sp", labelPt: "São Paulo", labelEn: "São Paulo", lat: -23.5505, lon: -46.6333, icon: "city", priority: "high" },
  { id: "campinas", labelPt: "Campinas", labelEn: "Campinas", lat: -22.9099, lon: -47.0626, icon: "city", priority: "high" },
  { id: "itu", labelPt: "Itu", labelEn: "Itu", lat: -23.2640, lon: -47.2990, icon: "city", priority: "low" },

  // Airports
  { id: "gru", labelPt: "GRU (Guarulhos)", labelEn: "GRU (Guarulhos)", lat: -23.4356, lon: -46.4731, icon: "airport", priority: "high" },
  { id: "cgh", labelPt: "CGH (Congonhas)", labelEn: "CGH (Congonhas)", lat: -23.6261, lon: -46.6564, icon: "airport", priority: "low" },
  { id: "vcp", labelPt: "VCP (Viracopos)", labelEn: "VCP (Viracopos)", lat: -23.0074, lon: -47.1345, icon: "airport", priority: "low" },

  // Venue (confirmed by edition data)
  { id: "maeda", labelPt: "Parque Maeda", labelEn: "Parque Maeda", lat: -23.2064, lon: -47.3861, icon: "venue", priority: "high" },
];

// Schematic connections (NOT real routes — illustrative only)
const CONNECTIONS: [string, string][] = [
  ["gru", "sp"],
  ["cgh", "sp"],
  ["sp", "campinas"],
  ["vcp", "campinas"],
  ["campinas", "itu"],
  ["itu", "maeda"],
];

// ---------------------------------------------------------------------------
// Projection: simple linear mapping from lat/lon to SVG coords
// Viewport covers southeastern SP state region
// ---------------------------------------------------------------------------

const BOUNDS = {
  minLat: -23.75,
  maxLat: -22.80,
  minLon: -47.55,
  maxLon: -46.35,
};

const SVG_W = 400;
const SVG_H = 320;
const PAD = 40;

function project(lat: number, lon: number): { x: number; y: number } {
  const xRatio = (lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon);
  const yRatio = (lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat);
  return {
    x: PAD + xRatio * (SVG_W - 2 * PAD),
    y: PAD + (1 - yRatio) * (SVG_H - 2 * PAD), // flip Y (lat increases north)
  };
}

// ---------------------------------------------------------------------------
// Point-by-id lookup
// ---------------------------------------------------------------------------

const pointById = new Map(POINTS.map((p) => [p.id, p]));

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function BrazilSchematicMap({ lang }: Props): JSX.Element {

  return (
    <figure
      className="journey-map-figure"
      role="img"
      aria-label={lang === "pt"
        ? "Mapa esquemático da região sudeste de São Paulo com aeroportos e local do festival"
        : "Schematic map of southeastern São Paulo with airports and festival venue"
      }
    >
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="journey-map-svg"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Background — editorial cream */}
        <rect x="0" y="0" width={SVG_W} height={SVG_H} rx="12" fill="#f5f0e6" />

        {/* Subtle region shape hint */}
        <rect x="0" y="0" width={SVG_W} height={SVG_H} rx="12" fill="url(#terrainGrad)" />

        <defs>
          <linearGradient id="terrainGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e8e2d4" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#d4e8d8" stopOpacity="0.3" />
          </linearGradient>
        </defs>

        {/* Schematic connections — dashed teal lines */}
        {CONNECTIONS.map(([fromId, toId]) => {
          const from = pointById.get(fromId);
          const to = pointById.get(toId);
          if (!from || !to) return null;
          const p1 = project(from.lat, from.lon);
          const p2 = project(to.lat, to.lon);
          return (
            <line
              key={`${fromId}-${toId}`}
              x1={p1.x} y1={p1.y}
              x2={p2.x} y2={p2.y}
              stroke="#5f8a8b"
              strokeWidth="1.5"
              strokeDasharray="6 4"
              strokeLinecap="round"
              opacity="0.6"
            />
          );
        })}

        {/* Points */}
        {POINTS.map((pt) => {
          const { x, y } = project(pt.lat, pt.lon);
          const label = lang === "pt" ? pt.labelPt : pt.labelEn;
          const r = pt.icon === "venue" ? 8 : pt.icon === "airport" ? 6 : 5;
          const fill = pt.icon === "venue"
            ? "#f5a623"
            : pt.icon === "airport"
              ? "#5f8a8b"
              : "#3d3828";

          return (
            <g key={pt.id}>
              {/* Dot */}
              <circle cx={x} cy={y} r={r} fill={fill} opacity="0.9" />
              {pt.icon === "venue" && (
                <circle cx={x} cy={y} r={r + 3} fill="none" stroke="#f5a623" strokeWidth="1.5" opacity="0.4" />
              )}
              {pt.icon === "airport" && (
                <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central"
                  fontSize="8" fill="white" fontWeight="bold">✈</text>
              )}
              {/* Label */}
              <text
                x={x + (pt.id === "cgh" || pt.id === "sp" ? -10 : 10)}
                y={y + (pt.id === "maeda" || pt.id === "vcp" ? -12 : 14)}
                textAnchor={pt.id === "cgh" || pt.id === "sp" ? "end" : "start"}
                fontSize={pt.priority === "high" ? "11" : "9.5"}
                fontFamily="'Albert Sans', sans-serif"
                fontWeight={pt.priority === "high" ? "600" : "400"}
                fill="#3d3828"
              >
                {label}
              </text>
            </g>
          );
        })}

        {/* North arrow */}
        <g transform={`translate(${SVG_W - 30}, 25)`}>
          <line x1="0" y1="12" x2="0" y2="0" stroke="#3d3828" strokeWidth="1.2" markerEnd="url(#arrow)" />
          <text x="0" y="22" textAnchor="middle" fontSize="9" fill="#3d3828" fontWeight="600">N</text>
          <defs>
            <marker id="arrow" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
              <polygon points="0,6 3,0 6,6" fill="#3d3828" />
            </marker>
          </defs>
        </g>

        {/* Scale reference */}
        <g transform={`translate(20, ${SVG_H - 20})`}>
          <line x1="0" y1="0" x2="50" y2="0" stroke="#3d3828" strokeWidth="1" />
          <line x1="0" y1="-3" x2="0" y2="3" stroke="#3d3828" strokeWidth="1" />
          <line x1="50" y1="-3" x2="50" y2="3" stroke="#3d3828" strokeWidth="1" />
          <text x="25" y="12" textAnchor="middle" fontSize="8" fill="#9c9080">~50 km</text>
        </g>
      </svg>

      {/* Disclaimer */}
      <figcaption className="journey-map-caption">
        {lang === "pt"
          ? "Mapa ilustrativo — distâncias e rotas são aproximadas"
          : "Illustrative map — distances and routes are approximate"
        }
      </figcaption>
    </figure>
  );
}
