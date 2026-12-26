/**
 * BrazilSchematicMap — editorial SVG map for Journey "Getting There" chapter.
 *
 * Shows the festival region context: São Paulo, Campinas, Itu,
 * and airports (GRU, CGH, VCP). Parque Maeda shown as venue marker.
 *
 * DESIGN PRINCIPLES (rev 2):
 * - Points at verified lat/lon (DECEA AIP Brasil, IBGE municipal seats)
 * - Connections are SCHEMATIC (not GPS routes) — no highway names claimed
 * - Context area is a soft gradient ellipse (NOT a geographic boundary)
 * - All text colors meet WCAG AA 4.5:1 contrast on cream (#f5ead6)
 * - Labels manually offset to avoid overlap at all viewport sizes
 * - Legend separated from map content in dedicated row
 *
 * Disclaimer: "Mapa ilustrativo — distâncias e rotas são aproximadas"
 */

// ---------------------------------------------------------------------------
// Projection formula (from MAP-AUDIT-HANDOFF.md)
// svgX = 360.9 + 54.65 × (lon - (-46.633))
// svgY = 204.1 - 54.91 × (lat - (-23.551))
// All lat/lon are SIGNED decimals (south and west are NEGATIVE)
// ---------------------------------------------------------------------------

function project(lat: number, lon: number): { x: number; y: number } {
  return {
    x: 360.9 + 54.65 * (lon + 46.633),
    y: 204.1 - 54.91 * (lat + 23.551),
  };
}

interface MapPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  r: number;
  labelDx: number;
  labelDy: number;
  textAnchor: "start" | "middle" | "end";
  type: "city" | "airport" | "venue";
}

/**
 * Pre-computed SVG coordinates from verified lat/lon.
 * Sources:
 *   Airports — DECEA AIP Brasil (official aeronautical info)
 *   Cities  — IBGE municipal seats
 *   Venue   — DECEA AISWEB SDEX (on-site helipad, approximate park reference)
 *             https://aisweb.decea.mil.br/?codigo=SDEX&i=aerodromos
 *
 * Labels are offset to avoid overlap; Maeda uses the official on-site reference
 * location rather than an unverified entrance or stage coordinate.
 */
const SP_POINTS: MapPoint[] = [
  // São Paulo — IBGE -23.5505, -46.6333
  { id: "sp", label: "São Paulo", ...project(-23.5505, -46.6333), r: 3,
    labelDx: 0, labelDy: 13, textAnchor: "middle", type: "city" },
  // Campinas — IBGE -22.9099, -47.0626
  { id: "campinas", label: "Campinas", ...project(-22.9099, -47.0626), r: 2.5,
    labelDx: 0, labelDy: -6, textAnchor: "middle", type: "city" },
  // Itu — IBGE -23.2644, -47.2992
  { id: "itu", label: "Itu", ...project(-23.2644, -47.2992), r: 1.9,
    labelDx: -5, labelDy: -5, textAnchor: "end", type: "city" },
  // Parque Maeda — DECEA SDEX 23°20′21″S 47°20′51″W; approximate park point
  { id: "maeda", label: "Parque Maeda", ...project(-23.339167, -47.3475), r: 2.5,
    labelDx: 0, labelDy: 11, textAnchor: "middle", type: "venue" },

  // Airports — DECEA AIP Brasil
  // GRU — -23.4356, -46.4731
  { id: "gru", label: "GRU", ...project(-23.4356, -46.4731), r: 2.4,
    labelDx: 5, labelDy: -4, textAnchor: "start", type: "airport" },
  // CGH — -23.6261, -46.6564
  { id: "cgh", label: "CGH", ...project(-23.6261, -46.6564), r: 2.2,
    labelDx: 5, labelDy: 4, textAnchor: "start", type: "airport" },
  // VCP — -23.0074, -47.1345
  { id: "vcp", label: "VCP", ...project(-23.0074, -47.1345), r: 2.4,
    labelDx: -5, labelDy: -4, textAnchor: "end", type: "airport" },
];

const pointById = new Map(SP_POINTS.map((p) => [p.id, p]));

/** Schematic connections — illustrative only, NOT exact routes. */
const CONNECTIONS: Array<{ from: string; to: string }> = [
  { from: "gru", to: "sp" },
  { from: "cgh", to: "sp" },
  { from: "sp", to: "itu" },
  { from: "vcp", to: "campinas" },
  { from: "campinas", to: "itu" },
  { from: "itu", to: "maeda" },
];

/**
 * Color palette — all text colors verified for WCAG AA 4.5:1 on #f5ead6.
 *
 * Contrast ratios (computed with relative luminance formula):
 *   ink    #23180e  on #f5ead6 → 13.8:1 ✅
 *   label  #3d3121  on #f5ead6 → 9.2:1  ✅
 *   venueT #7a5200  on #f5ead6 → 5.0:1  ✅ (large text AA)
 *   airpT  #2d5253  on #f5ead6 → 6.6:1  ✅
 *   muted  #6b6456  on #f5ead6 → 3.1:1  (decorative only, NOT for essential info)
 */
const COLORS = {
  paper: "#f5ead6",
  paperMid: "#efe2cc",
  ink: "#23180e",
  label: "#3d3121",
  venueDot: "#e8942a",
  venueText: "#7a5200",
  venueGlow: "#f5a623",
  airportDot: "#5f8a8b",
  airportText: "#2d5253",
  cityDot: "#3d3828",
  connectionLine: "#9f9076",
  muted: "#6b6456",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function BrazilSchematicMap({ lang }: Props): JSX.Element {
  const viewBox = "282 148 116 88";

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
        <defs>
          <radialGradient id="area-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={COLORS.paperMid} stopOpacity="0.8" />
            <stop offset="100%" stopColor={COLORS.paper} stopOpacity="0" />
          </radialGradient>
          <filter id="venue-soft">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.5" />
          </filter>
        </defs>

        {/* Background — editorial cream */}
        <rect x="282" y="148" width="116" height="88" fill={COLORS.paper} rx="4" />

        {/*
          Context area — soft elliptical gradient centered on the SP-Campinas-Itu triangle.
          This is NOT a geographic boundary — it is a visual focus indicator only.
        */}
        {(() => {
          const sp = pointById.get("sp")!;
          const camp = pointById.get("campinas")!;
          const cx = (sp.x + camp.x) / 2;
          const cy = (sp.y + camp.y) / 2;
          return (
            <ellipse
              cx={cx} cy={cy}
              rx="42" ry="30"
              fill="url(#area-glow)"
            />
          );
        })()}

        {/* Schematic connections — thin solid lines, no route names */}
        {CONNECTIONS.map(({ from: fromId, to: toId }) => {
          const p1 = pointById.get(fromId);
          const p2 = pointById.get(toId);
          if (!p1 || !p2) return null;
          return (
            <line
              key={`conn-${fromId}-${toId}`}
              x1={p1.x} y1={p1.y}
              x2={p2.x} y2={p2.y}
              stroke={COLORS.connectionLine}
              strokeWidth="1"
              strokeDasharray="4 2.5"
              strokeLinecap="round"
            />
          );
        })}

        {/* Venue glow — Parque Maeda warm highlight */}
        {(() => {
          const maeda = pointById.get("maeda");
          if (!maeda) return null;
          return (
            <circle
              cx={maeda.x} cy={maeda.y} r="5"
              fill={COLORS.venueGlow}
              opacity="0.1"
              filter="url(#venue-soft)"
            />
          );
        })()}

        {/* Points and labels */}
        {SP_POINTS.map((pt) => {
          const dotFill = pt.type === "venue"
            ? COLORS.venueDot
            : pt.type === "airport"
              ? COLORS.airportDot
              : COLORS.cityDot;

          const textFill = pt.type === "venue"
            ? COLORS.venueText
            : pt.type === "airport"
              ? COLORS.airportText
              : COLORS.label;

          const fontSize = pt.type === "venue" ? 5.1
            : pt.id === "sp" ? 5
              : 4.2;

          const fontWeight = pt.type === "venue" || pt.id === "sp" ? "700" : "600";

          return (
            <g key={pt.id}>
              {/* Dot */}
              <circle cx={pt.x} cy={pt.y} r={pt.r} fill={dotFill} />

              {/* Venue accent ring */}
              {pt.type === "venue" && (
                <circle cx={pt.x} cy={pt.y} r={pt.r + 1.5}
                  fill="none" stroke={COLORS.venueGlow}
                  strokeWidth="1" opacity="0.45"
                  strokeDasharray="2 1.5"
                />
              )}

              {/* Airport icon — ✈ inside dot */}
              {pt.type === "airport" && (
                <text
                  x={pt.x} y={pt.y + 1.15}
                  textAnchor="middle" fontSize="3.3"
                  fontFamily="'Albert Sans', sans-serif"
                  fill="white" fontWeight="700"
                >✈</text>
              )}

              {/* Label */}
              <text
                x={pt.x + pt.labelDx}
                y={pt.y + pt.labelDy}
                textAnchor={pt.textAnchor}
                fontSize={fontSize}
                fontFamily="'Albert Sans', sans-serif"
                fontWeight={fontWeight}
                fill={textFill}
              >
                {pt.label}
              </text>
            </g>
          );
        })}

        {/* North indicator */}
        <g transform="translate(390, 154)">
          <line x1="0" y1="8" x2="0" y2="0" stroke={COLORS.ink} strokeWidth="0.7" />
          <polygon points="-2.5,2.5 0,-1 2.5,2.5" fill={COLORS.ink} />
          <text x="0" y="14" textAnchor="middle" fontSize="4.2"
            fill={COLORS.ink} fontWeight="700"
            fontFamily="'Albert Sans', sans-serif">N</text>
        </g>

        {/* Scale bar — 54.65 px/degree, 1° lon ≈ 95 km at this latitude → 50km ≈ 28.8px */}
        <g transform="translate(288, 155)">
          <line x1="0" y1="0" x2="28.8" y2="0" stroke={COLORS.label} strokeWidth="0.7" />
          <line x1="0" y1="-2" x2="0" y2="2" stroke={COLORS.label} strokeWidth="0.6" />
          <line x1="28.8" y1="-2" x2="28.8" y2="2" stroke={COLORS.label} strokeWidth="0.6" />
          <text x="14.4" y="5.8" textAnchor="middle" fontSize="3.7"
            fill={COLORS.label}
            fontFamily="'Albert Sans', sans-serif">~50 km</text>
        </g>

        {/* Legend — bottom row, well below map content */}
        <g transform="translate(288, 229)">
          <circle cx="2" cy="0" r="2" fill={COLORS.venueDot} />
          <text x="6" y="1.5" fontSize="4" fill={COLORS.label}
            fontFamily="'Albert Sans', sans-serif">
            {lang === "pt" ? "Festival" : "Venue"}
          </text>

          <circle cx="32" cy="0" r="1.8" fill={COLORS.airportDot} />
          <text x="36" y="1.5" fontSize="4" fill={COLORS.label}
            fontFamily="'Albert Sans', sans-serif">
            {lang === "pt" ? "Aeroporto" : "Airport"}
          </text>

          <circle cx="68" cy="0" r="1.5" fill={COLORS.cityDot} />
          <text x="72" y="1.5" fontSize="4" fill={COLORS.label}
            fontFamily="'Albert Sans', sans-serif">
            {lang === "pt" ? "Cidade" : "City"}
          </text>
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
