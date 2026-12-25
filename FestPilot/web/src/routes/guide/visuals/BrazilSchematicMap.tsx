/**
 * Brazil location map for the "location" article.
 *
 * Two views:
 *   1. Brazil outline with SP state highlighted and festival marker
 *   2. SP state outline zoomed with city positions
 *
 * All outlines are real geographic boundaries from Natural Earth 110m (country)
 * and 10m (admin-1 / state) datasets, simplified with Douglas-Peucker.
 * City positions are actual lat/lon projected to SVG coordinates.
 * Natural Earth data is public domain — no attribution legally required,
 * but we keep the disclaimer for transparency.
 *
 * Source: https://www.naturalearthdata.com/ (public domain)
 */
import { useState } from "react";

interface Props {
  lang: "en" | "pt";
}

export function BrazilSchematicMap({ lang }: Props): JSX.Element {
  const [showZoom, setShowZoom] = useState(false);

  return (
    <div className="guide-visual brazil-map" data-testid="guide-visual-location-map">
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

      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Contorno geográfico real. Fonte: Natural Earth (domínio público)."
          : "Real geographic outline. Source: Natural Earth (public domain)."}
      </p>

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
// Brazil outline — Natural Earth 110m admin-0, Douglas-Peucker simplified
// 87 control points, projected to 310×340 SVG viewBox
// ---------------------------------------------------------------------------
const BRAZIL_OUTLINE =
  "M 162.3,313.9 L 160.2,309.8 L 163.5,306.2 L 159.2,301.2 L 135.7,286.9 " +
  "L 130.9,287.7 L 160.2,263.4 L 160.4,257.5 L 156.7,253.2 L 153.0,254.6 " +
  "L 155.5,241.9 L 147.3,241.5 L 144.4,229.6 L 128.6,227.7 L 126.9,213.5 " +
  "L 131.8,198.7 L 126.0,192.1 L 126.3,184.9 L 112.2,184.6 L 109.6,166.2 " +
  "L 81.4,156.5 L 73.4,149.9 L 73.9,136.6 L 64.2,137.8 L 52.2,145.8 " +
  "L 35.4,145.8 L 35.9,134.6 L 29.8,138.9 L 23.3,138.7 L 15.6,134.4 " +
  "L 17.2,131.2 L 10.0,120.1 L 16.4,113.5 L 18.1,103.4 L 33.6,95.9 " +
  "L 40.2,96.2 L 43.7,72.8 L 39.3,60.5 L 45.0,60.0 L 45.2,57.2 " +
  "L 40.9,56.4 L 40.8,51.8 L 57.6,49.4 L 61.1,56.1 L 72.3,58.7 " +
  "L 88.4,48.2 L 81.8,46.0 L 81.1,36.4 L 77.7,34.5 L 90.5,36.6 " +
  "L 106.2,31.0 L 107.9,26.1 L 113.5,27.4 L 116.7,35.2 L 113.5,44.1 " +
  "L 120.5,54.7 L 133.0,50.1 L 142.9,51.1 L 143.1,45.9 L 165.5,48.8 " +
  "L 177.5,33.4 L 183.4,50.4 L 187.4,51.7 L 187.6,56.8 L 182.0,62.8 " +
  "L 184.3,65.1 L 197.4,66.2 L 197.7,73.6 L 203.3,68.8 L 224.8,75.9 " +
  "L 228.4,80.3 L 227.2,84.4 L 235.8,82.1 L 261.2,85.7 L 281.6,100.1 " +
  "L 293.6,102.5 L 300.0,118.7 L 297.1,130.9 L 270.9,160.9 L 266.5,196.5 " +
  "L 254.1,226.5 L 246.4,234.2 L 226.7,237.0 L 204.6,248.3 L 198.3,255.6 " +
  "L 195.4,276.3 L 162.3,313.9 Z";

// SP state within Brazil viewBox — Natural Earth 10m admin-1, Douglas-Peucker simplified
// 61 control points, same projection as BRAZIL_OUTLINE
const SP_REGION =
  "M 226.1,237.0 L 221.1,239.0 L 221.0,240.5 L 217.7,240.0 L 214.6,241.9 " +
  "L 213.9,240.8 L 214.0,242.0 L 201.6,249.4 L 202.8,249.6 L 201.4,251.4 " +
  "L 200.3,249.3 L 197.7,249.5 L 198.4,247.3 L 197.7,246.8 L 192.4,246.7 " +
  "L 192.9,244.4 L 190.2,240.9 L 189.9,236.3 L 187.4,233.7 L 181.5,234.0 " +
  "L 177.2,231.8 L 171.9,230.9 L 170.8,231.8 L 165.4,231.2 L 163.8,232.2 " +
  "L 169.7,227.7 L 172.1,224.5 L 171.7,223.5 L 173.4,222.1 L 175.5,216.6 " +
  "L 183.1,210.8 L 192.6,212.0 L 193.0,214.4 L 194.6,213.3 L 195.3,215.5 " +
  "L 195.9,213.3 L 200.2,213.2 L 200.3,212.3 L 201.4,213.3 L 203.1,212.1 " +
  "L 205.9,211.9 L 207.6,213.7 L 207.2,215.5 L 208.6,217.0 L 207.7,218.9 " +
  "L 209.4,222.6 L 213.0,223.0 L 211.5,229.3 L 213.9,230.9 L 213.2,232.0 " +
  "L 214.1,233.3 L 218.3,233.3 L 218.8,231.3 L 221.2,231.8 L 225.4,230.0 " +
  "L 227.0,231.5 L 229.9,231.4 L 229.5,233.1 L 225.7,234.3 L 225.1,236.1 " +
  "L 226.1,237.0 Z";

// Festival marker: Itu / Parque Maeda — real lat/lon projected
const FESTIVAL_X = 207.2;
const FESTIVAL_Y = 236.3;


function BrazilOverview({ lang }: { lang: "en" | "pt" }): JSX.Element {
  return (
    <svg
      viewBox="0 0 310 340"
      width="100%"
      style={{ display: "block", maxWidth: 360, margin: "0 auto" }}
      role="img"
      aria-label={
        lang === "pt"
          ? "Mapa do Brasil com estado de São Paulo e localização do festival em destaque"
          : "Map of Brazil with São Paulo state and festival location highlighted"
      }
    >
      {/* Country outline */}
      <path
        d={BRAZIL_OUTLINE}
        fill="rgba(255, 190, 60, 0.04)"
        stroke="var(--muted)"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />

      {/* SP state highlighted */}
      <path
        d={SP_REGION}
        fill="rgba(245, 166, 35, 0.18)"
        stroke="var(--accent)"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />

      {/* SP label */}
      <text
        x={195}
        y={254}
        textAnchor="middle"
        fill="var(--accent)"
        fontSize={13}
        fontWeight={700}
        fontFamily="'Oswald', sans-serif"
      >
        SP
      </text>

      {/* Festival marker — pulsing dot */}
      <circle cx={FESTIVAL_X} cy={FESTIVAL_Y} r={6} fill="var(--accent)" opacity={0.25}>
        <animate attributeName="r" values="6;10;6" dur="2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.25;0.08;0.25" dur="2s" repeatCount="indefinite" />
      </circle>
      <circle cx={FESTIVAL_X} cy={FESTIVAL_Y} r={3.5} fill="var(--accent)" />

      {/* Festival label */}
      <text
        x={FESTIVAL_X - 14}
        y={FESTIVAL_Y - 10}
        textAnchor="end"
        fill="var(--accent)"
        fontSize={10}
        fontWeight={700}
        fontFamily="'Albert Sans', system-ui, sans-serif"
      >
        {lang === "pt" ? "Itu" : "Itu"}
      </text>

      {/* North / cardinal hint */}
      <g transform="translate(282, 20)">
        <line x1={0} y1={12} x2={0} y2={0} stroke="var(--muted)" strokeWidth={1} />
        <polygon points="0,0 -3,6 3,6" fill="var(--muted)" />
        <text x={0} y={-4} textAnchor="middle" fill="var(--muted)" fontSize={8} fontWeight={600} fontFamily="'Albert Sans', sans-serif">
          N
        </text>
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// SP zoom — real geographic state outline with city markers
// Natural Earth 10m admin-1, Douglas-Peucker simplified (101 points)
// SVG base canvas: 500×300 (full state), viewBox cropped to city region
// ---------------------------------------------------------------------------

// SP state outline in base coordinates (500×300 canvas)
const SP_STATE_PATH =
  "M 464.8,193.3 L 454.4,193.2 L 447.6,196.3 L 446.1,202.2 L 427.4,207.8 " +
  "L 426.7,219.5 L 402.8,215.4 L 387.4,220.2 L 382.6,223.9 L 389.3,221.3 " +
  "L 386.3,227.7 L 379.7,229.8 L 374.4,221.8 L 370.6,224.7 L 374.9,230.0 " +
  "L 344.3,243.6 L 340.0,251.8 L 306.3,269.9 L 288.4,286.0 L 283.5,285.2 " +
  "L 292.5,286.4 L 281.8,300.0 L 284.5,295.8 L 276.5,294.4 L 273.7,284.0 " +
  "L 263.4,281.0 L 259.0,287.7 L 254.9,285.9 L 259.7,269.4 L 254.6,265.9 " +
  "L 215.6,265.0 L 214.4,258.3 L 219.6,247.8 L 199.2,222.2 L 201.6,213.0 " +
  "L 196.1,202.1 L 196.9,188.3 L 178.4,168.9 L 135.5,171.6 L 129.2,164.4 " +
  "L 103.7,155.1 L 84.7,155.7 L 64.5,148.0 L 56.2,154.7 L 16.4,150.7 " +
  "L 4.4,157.9 L 15.3,144.6 L 47.9,125.0 L 51.5,115.5 L 65.7,101.4 " +
  "L 62.4,93.6 L 75.3,83.7 L 75.1,72.9 L 88.2,58.3 L 91.0,43.0 " +
  "L 146.8,0.0 L 216.9,8.8 L 215.5,18.3 L 219.9,26.5 L 231.6,18.7 " +
  "L 233.4,32.3 L 237.1,34.4 L 241.6,18.7 L 273.1,18.0 L 274.1,11.2 " +
  "L 282.4,18.7 L 286.9,12.0 L 292.8,15.9 L 294.3,9.5 L 306.2,12.6 " +
  "L 315.3,8.2 L 328.0,21.7 L 324.9,34.3 L 334.9,45.4 L 328.6,60.0 " +
  "L 340.8,86.9 L 360.1,85.2 L 367.6,89.8 L 367.1,97.9 L 358.9,109.4 " +
  "L 361.7,119.0 L 357.3,123.5 L 362.6,126.8 L 356.9,136.3 L 374.4,148.6 " +
  "L 369.4,156.2 L 375.9,160.9 L 376.1,166.4 L 407.0,165.9 L 410.3,160.2 " +
  "L 405.8,158.2 L 410.3,151.7 L 428.2,155.1 L 459.2,141.7 L 471.5,153.0 " +
  "L 492.8,151.8 L 495.6,157.3 L 489.6,164.3 L 461.3,173.2 L 457.3,186.6 " +
  "L 464.8,193.3 Z";

// City positions — real lat/lon projected to base coordinates
// Label offsets use leader lines to avoid overlap in the tight cluster
const SP_CITIES: Array<{
  id: string;
  label: string;
  x: number;
  y: number;
  r: number;
  main: boolean;
  labelX: number;
  labelY: number;
  textAnchor: "start" | "middle" | "end";
}> = [
  // Campinas — northernmost, label above (clear space)
  { id: "campinas", label: "Campinas", x: 337.6, y: 168.9, r: 2, main: false,
    labelX: 337.6, labelY: 149, textAnchor: "middle" },
  // Jundiaí — mid-right, label to right
  { id: "jundiai", label: "Jundiaí", x: 347.2, y: 184.3, r: 1.8, main: false,
    labelX: 393, labelY: 177, textAnchor: "end" },
  // São Paulo — southeast, label to right-below
  { id: "sp-city", label: "São Paulo", x: 360.9, y: 204.1, r: 2.5, main: false,
    labelX: 397, labelY: 220, textAnchor: "end" },
  // Itu — mid-left, label to left-above
  { id: "itu", label: "Itu", x: 324.5, y: 188.5, r: 2.5, main: true,
    labelX: 283, labelY: 178, textAnchor: "start" },
  // Parque Maeda — southwest, label to left-below
  { id: "maeda", label: "P. Maeda", x: 321.8, y: 192.7, r: 3, main: true,
    labelX: 283, labelY: 215, textAnchor: "start" },
];

function SPZoomView({ lang }: { lang: "en" | "pt" }): JSX.Element {
  // Tighter viewBox crops to the city cluster — 1.8× more zoom than before
  return (
    <div>
      <svg
        viewBox="275 135 130 100"
        width="100%"
        style={{ display: "block", maxWidth: 360, margin: "0 auto" }}
        role="img"
        aria-label={
          lang === "pt"
            ? "Mapa do estado de São Paulo com cidades e localização do festival"
            : "Map of São Paulo state with cities and festival location"
        }
      >
        {/* Full SP state shape (partially visible through viewBox crop) */}
        <path
          d={SP_STATE_PATH}
          fill="rgba(245, 166, 35, 0.06)"
          stroke="var(--border)"
          strokeWidth={0.6}
          strokeDasharray="3 2"
        />

        {/* City markers with leader lines to offset labels */}
        {SP_CITIES.map((loc) => (
          <g key={loc.id}>
            {/* Leader line from marker to label position */}
            <line
              x1={loc.x}
              y1={loc.y}
              x2={loc.labelX}
              y2={loc.labelY}
              stroke={loc.main ? "var(--accent)" : "var(--muted)"}
              strokeWidth={0.4}
              strokeDasharray="2 1.5"
              opacity={0.5}
            />

            {/* Pulsing halo for festival venues */}
            {loc.main && (
              <circle cx={loc.x} cy={loc.y} r={loc.r + 3} fill="var(--accent)" opacity={0.15}>
                <animate
                  attributeName="r"
                  values={`${loc.r + 3};${loc.r + 6};${loc.r + 3}`}
                  dur="2s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0.15;0.05;0.15"
                  dur="2s"
                  repeatCount="indefinite"
                />
              </circle>
            )}

            {/* City marker dot — smaller for readability */}
            <circle
              cx={loc.x}
              cy={loc.y}
              r={loc.r}
              fill={loc.main ? "var(--accent)" : "var(--glass)"}
              stroke={loc.main ? "var(--accent)" : "var(--muted)"}
              strokeWidth={loc.main ? 1 : 0.5}
            />

            {/* Label at end of leader line */}
            <text
              x={loc.labelX}
              y={loc.labelY}
              textAnchor={loc.textAnchor}
              dominantBaseline="central"
              fill={loc.main ? "var(--accent)" : "var(--ink)"}
              fontSize={loc.main ? 7 : 6}
              fontWeight={loc.main ? 700 : 500}
              fontFamily="'Albert Sans', system-ui, sans-serif"
            >
              {loc.label}
            </text>
          </g>
        ))}

        {/* Festival icon at Maeda — small to fit reduced marker */}
        <text
          x={321.8}
          y={192.7}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--bg)"
          fontSize={2.5}
          fontFamily="'Material Symbols Rounded'"
        >
          festival
        </text>
      </svg>

      {/* Festival venue callout */}
      <div
        className="glass"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 14px",
          borderRadius: 10,
          marginTop: 10,
          borderLeft: "3px solid var(--accent)",
        }}
      >
        <span className="ms" style={{ fontSize: 20, color: "var(--accent)" }}>
          festival
        </span>
        <span style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.4 }}>
          <strong style={{ color: "var(--accent)" }}>Parque Maeda</strong>
          {" — "}
          {lang === "pt" ? "Itu, SP" : "Itu, SP"}
        </span>
      </div>

      {/* Address reading tip */}
      <div
        className="glass"
        style={{
          padding: 12,
          borderRadius: 10,
          marginTop: 8,
          borderLeft: "3px solid var(--accent)",
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>
          {lang === "pt" ? "Lendo um endereço" : "Reading an address"}
        </div>
        <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          {lang === "pt"
            ? '"Itu, SP" — Itu é a cidade, SP é o estado (São Paulo).'
            : '"Itu, SP" — Itu is the city, SP is the state (São Paulo).'}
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
