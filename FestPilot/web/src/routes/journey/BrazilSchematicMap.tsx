/**
 * BrazilSchematicMap — editorial SVG map of southeastern Brazil.
 *
 * Shows the festival region context: São Paulo, Campinas, Itu,
 * and airports (GRU, CGH, VCP). Parque Maeda shown as venue marker.
 *
 * Coordinates from DECEA AIP Brasil (airports) and IBGE/Natural Earth (cities).
 * Projection formula verified against MAP-AUDIT-HANDOFF.md.
 * Lines between points are SCHEMATIC (not real roads/routes).
 *
 * Disclaimer: "Mapa ilustrativo — distâncias e rotas são aproximadas"
 */

// No external dependencies — pure SVG rendering from static data.

// ---------------------------------------------------------------------------
// Projection formula (from MAP-AUDIT-HANDOFF.md)
// svgX = 360.9 + 54.65 × (lon + 46.633)
// svgY = 204.1 - 54.91 × (23.551 + lat)
// All lat/lon are SIGNED decimals (south and west are NEGATIVE)
// ---------------------------------------------------------------------------

interface MapPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  r: number;
  main: boolean;
  labelX: number;
  labelY: number;
  textAnchor: "start" | "middle" | "end";
  type: "city" | "airport" | "venue";
}

/**
 * Pre-computed SVG coordinates from verified lat/lon.
 * Source: MAP-AUDIT-HANDOFF.md § 3c & § 3f
 */
const SP_POINTS: MapPoint[] = [
  // Cities (from existing verified map)
  { id: "sp", label: "São Paulo", x: 360.9, y: 204.1, r: 3, main: false,
    labelX: 355, labelY: 215, textAnchor: "end", type: "city" },
  { id: "campinas", label: "Campinas", x: 337.6, y: 168.9, r: 2.5, main: false,
    labelX: 337, labelY: 162, textAnchor: "middle", type: "city" },
  { id: "itu", label: "Itu", x: 324.5, y: 188.5, r: 2.5, main: true,
    labelX: 318, labelY: 185, textAnchor: "end", type: "city" },
  { id: "maeda", label: "P. Maeda", x: 321.8, y: 192.7, r: 3.5, main: true,
    labelX: 310, labelY: 198, textAnchor: "end", type: "venue" },

  // Airports — DECEA AIP Brasil coordinates, projected
  { id: "gru", label: "GRU ✈", x: 369.6, y: 197.8, r: 2.5, main: false,
    labelX: 395, labelY: 195, textAnchor: "end", type: "airport" },
  { id: "cgh", label: "CGH ✈", x: 359.7, y: 208.3, r: 2, main: false,
    labelX: 395, labelY: 212, textAnchor: "end", type: "airport" },
  { id: "vcp", label: "VCP ✈", x: 333.5, y: 174.3, r: 2.5, main: false,
    labelX: 290, labelY: 172, textAnchor: "start", type: "airport" },
];

/** Schematic connections — NOT real routes, illustrative only. */
const CONNECTIONS: Array<{ from: string; to: string; label?: string }> = [
  { from: "gru", to: "sp" },
  { from: "cgh", to: "sp" },
  { from: "sp", to: "itu" },
  { from: "vcp", to: "campinas" },
  { from: "campinas", to: "itu" },
  { from: "itu", to: "maeda" },
];

const pointById = new Map(SP_POINTS.map((p) => [p.id, p]));

// Colors
const COLORS = {
  paper: "#f5ead6",
  ink: "#23180e",
  secondary: "#4e4a42",
  teal: "#5f8a8b",
  venue: "#f5a623",
  airport: "#5f8a8b",
  city: "#3d3828",
  water: "#b8d4e3",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function BrazilSchematicMap({ lang }: Props): JSX.Element {
  const viewBox = "275 140 130 95";

  return (
    <figure
      className="journey-map-figure"
      role="img"
      aria-label={lang === "pt"
        ? "Mapa esquemático da região de São Paulo com aeroportos e local do festival"
        : "Schematic map of São Paulo region with airports and festival venue"
      }
    >
      <svg
        viewBox={viewBox}
        className="journey-map-svg"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Background — editorial cream */}
        <rect x="275" y="140" width="130" height="95" fill={COLORS.paper} />

        {/* Schematic connections — dashed teal lines */}
        {CONNECTIONS.map(({ from: fromId, to: toId }) => {
          const p1 = pointById.get(fromId);
          const p2 = pointById.get(toId);
          if (!p1 || !p2) return null;
          return (
            <line
              key={`${fromId}-${toId}`}
              x1={p1.x} y1={p1.y}
              x2={p2.x} y2={p2.y}
              stroke={COLORS.teal}
              strokeWidth="0.8"
              strokeDasharray="3 2"
              strokeLinecap="round"
              opacity="0.5"
            />
          );
        })}

        {/* Points */}
        {SP_POINTS.map((pt) => {
          const fill = pt.type === "venue"
            ? COLORS.venue
            : pt.type === "airport"
              ? COLORS.airport
              : COLORS.city;

          return (
            <g key={pt.id}>
              <circle cx={pt.x} cy={pt.y} r={pt.r} fill={fill} opacity="0.9" />
              {pt.type === "venue" && (
                <circle cx={pt.x} cy={pt.y} r={pt.r + 2} fill="none"
                  stroke={COLORS.venue} strokeWidth="0.8" opacity="0.4" />
              )}
              <text
                x={pt.labelX}
                y={pt.labelY}
                textAnchor={pt.textAnchor}
                fontSize={pt.main ? "7" : "6"}
                fontFamily="'Albert Sans', sans-serif"
                fontWeight={pt.main ? "600" : "400"}
                fill={COLORS.ink}
              >
                {pt.label}
              </text>
            </g>
          );
        })}

        {/* North indicator */}
        <g transform="translate(395, 148)">
          <line x1="0" y1="8" x2="0" y2="0" stroke={COLORS.ink} strokeWidth="0.6" />
          <polygon points="-2,2 0,-1 2,2" fill={COLORS.ink} />
          <text x="0" y="14" textAnchor="middle" fontSize="5" fill={COLORS.ink} fontWeight="600">N</text>
        </g>

        {/* Scale bar — ~27px ≈ 50km at this projection scale */}
        <g transform="translate(280, 228)">
          <line x1="0" y1="0" x2="27.3" y2="0" stroke={COLORS.secondary} strokeWidth="0.6" />
          <line x1="0" y1="-2" x2="0" y2="2" stroke={COLORS.secondary} strokeWidth="0.6" />
          <line x1="27.3" y1="-2" x2="27.3" y2="2" stroke={COLORS.secondary} strokeWidth="0.6" />
          <text x="13.6" y="7" textAnchor="middle" fontSize="4.5" fill={COLORS.secondary}>~50 km</text>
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
