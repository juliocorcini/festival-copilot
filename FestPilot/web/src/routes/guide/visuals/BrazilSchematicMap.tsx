/**
 * Brazil location map for the "location" article.
 *
 * Two views:
 *   1. Brazil silhouette with SP state highlighted and festival marker
 *   2. SP zoom showing São Paulo → Itu → Parque Maeda
 *
 * Outline simplified from Natural Earth public domain data.
 * IBGE / Natural Earth data is public domain — no attribution required,
 * but we keep the disclaimer for transparency.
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
          ? "Contorno simplificado. Dados geográficos: domínio público (Natural Earth)."
          : "Simplified outline. Geographic data: public domain (Natural Earth)."}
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
// Brazil outline — simplified geographic silhouette
// ---------------------------------------------------------------------------

// Simplified Brazil outline path (public domain, Natural Earth).
// Traced clockwise from the northern Amapá coast. ~40 control points.
const BRAZIL_OUTLINE =
  "M 170,12 " +
  "C 185,8 205,5 220,12 " +   // Amapá → Pará coast
  "C 235,18 248,28 260,38 " +  // Pará → Maranhão
  "C 272,48 282,58 288,70 " +  // Ceará coast
  "C 294,82 296,90 292,98 " +  // Northeast tip (Natal/PB)
  "C 288,106 284,115 278,125 " + // Pernambuco
  "C 272,138 265,150 260,162 " + // Alagoas/Sergipe/Bahia
  "C 255,175 252,188 250,200 " + // Bahia south
  "C 248,212 244,222 238,232 " + // Espírito Santo
  "C 232,242 226,250 220,255 " + // Rio de Janeiro
  "C 214,261 208,266 200,272 " + // São Paulo coast
  "C 192,278 185,284 178,292 " + // Paraná/SC
  "C 172,302 168,312 165,320 " + // RS coast
  "C 162,326 158,328 154,326 " + // RS south → border
  "C 150,322 148,315 150,306 " + // RS → PR west border
  "C 152,296 148,282 142,270 " + // Foz do Iguaçu area
  "C 134,255 125,242 118,228 " + // Paraguay border
  "C 112,215 105,200 100,188 " + // MS/GO border
  "C 92,172 78,160 65,150 " +    // Bolivia border (MT)
  "C 50,140 35,130 22,118 " +    // Rondônia/Acre
  "C 12,108 8,98 10,88 " +       // Acre tip
  "C 14,78 22,68 32,60 " +       // Peru border
  "C 42,52 55,44 65,38 " +       // Colombia border
  "C 78,30 92,22 108,16 " +      // Venezuela border
  "C 125,10 145,6 155,8 " +      // Guyana border
  "C 160,10 165,11 170,12 Z";    // close path

// SP state region (approximate boundary within the country outline).
const SP_REGION =
  "M 220,255 " +      // coast near Santos
  "C 216,250 212,244 206,240 " + // coast going north
  "C 198,235 190,232 182,234 " + // northern SP border
  "C 174,236 168,240 165,246 " + // NW corner (MS border)
  "C 163,252 165,258 170,264 " + // southern border (PR)
  "C 180,270 192,274 200,272 " + // PR border
  "C 208,268 215,262 220,255 Z"; // back to coast

// Festival location marker (Itu / Parque Maeda)
const FESTIVAL_X = 200;
const FESTIVAL_Y = 244;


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
        x={188}
        y={260}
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
// SP zoom — São Paulo → Itu → Parque Maeda detail
// ---------------------------------------------------------------------------

function SPZoomView({ lang }: { lang: "en" | "pt" }): JSX.Element {
  // SP state zoom: showing key locations with connecting routes
  const locations = [
    { id: "sp-city", label: "São Paulo", x: 230, y: 130, r: 7, main: false },
    { id: "campinas", label: "Campinas", x: 165, y: 50, r: 5, main: false },
    { id: "jundiai", label: "Jundiaí", x: 185, y: 75, r: 4, main: false },
    { id: "itu", label: "Itu", x: 140, y: 95, r: 7, main: true },
    { id: "maeda", label: "Parque Maeda", x: 125, y: 120, r: 8, main: true },
  ];

  const routes = [
    { from: "sp-city", to: "jundiai", label: "~60 km", labelOffset: { x: 15, y: -5 } },
    { from: "jundiai", to: "itu", label: "~40 km", labelOffset: { x: -20, y: -5 } },
    { from: "campinas", to: "itu", label: "~65 km", labelOffset: { x: -25, y: 10 } },
    { from: "itu", to: "maeda", label: "~8 km", labelOffset: { x: 20, y: 5 } },
  ];

  const locMap = Object.fromEntries(locations.map((l) => [l.id, l]));

  return (
    <div>
      <svg
        viewBox="0 0 300 180"
        width="100%"
        style={{ display: "block", maxWidth: 360, margin: "0 auto" }}
        role="img"
        aria-label={
          lang === "pt"
            ? "Mapa de São Paulo estado mostrando São Paulo, Campinas, Jundiaí, Itu e Parque Maeda"
            : "Map of São Paulo state showing São Paulo, Campinas, Jundiaí, Itu and Parque Maeda"
        }
      >
        {/* SP state shape hint (background) */}
        <path
          d="M 268,105 C 265,95 258,80 245,65 C 230,48 210,35 185,28 C 160,22 135,25 115,32 C 95,40 78,52 68,68 C 58,84 55,100 58,118 C 62,136 72,148 90,155 C 110,162 140,165 170,160 C 200,155 230,145 250,132 C 260,124 268,115 268,105 Z"
          fill="rgba(245, 166, 35, 0.06)"
          stroke="var(--border)"
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />

        {/* Route lines */}
        {routes.map((r) => {
          const from = locMap[r.from];
          const to = locMap[r.to];
          return (
            <g key={`${r.from}-${r.to}`}>
              <line
                x1={from.x} y1={from.y}
                x2={to.x} y2={to.y}
                stroke="var(--border)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <text
                x={(from.x + to.x) / 2 + r.labelOffset.x}
                y={(from.y + to.y) / 2 + r.labelOffset.y}
                textAnchor="middle"
                fill="var(--muted)"
                fontSize={9}
                fontFamily="'Albert Sans', system-ui, sans-serif"
              >
                {r.label}
              </text>
            </g>
          );
        })}

        {/* Location markers */}
        {locations.map((loc) => (
          <g key={loc.id}>
            {loc.main && (
              <circle cx={loc.x} cy={loc.y} r={loc.r + 4} fill="var(--accent)" opacity={0.15}>
                <animate attributeName="r" values={`${loc.r + 4};${loc.r + 8};${loc.r + 4}`} dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.15;0.05;0.15" dur="2s" repeatCount="indefinite" />
              </circle>
            )}
            <circle
              cx={loc.x} cy={loc.y} r={loc.r}
              fill={loc.main ? "var(--accent)" : "var(--glass)"}
              stroke={loc.main ? "var(--accent)" : "var(--muted)"}
              strokeWidth={loc.main ? 2 : 1}
            />
            <text
              x={loc.x}
              y={loc.y - loc.r - 6}
              textAnchor="middle"
              fill={loc.main ? "var(--accent)" : "var(--ink)"}
              fontSize={loc.main ? 12 : 10}
              fontWeight={loc.main ? 700 : 500}
              fontFamily="'Albert Sans', system-ui, sans-serif"
            >
              {loc.label}
            </text>
          </g>
        ))}

        {/* Festival icon at Maeda */}
        <text
          x={125} y={124}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--bg)"
          fontSize={9}
          fontFamily="'Material Symbols Rounded'"
        >
          festival
        </text>
      </svg>

      {/* Address reading tip */}
      <div className="glass" style={{ padding: 12, borderRadius: 10, marginTop: 12, borderLeft: "3px solid var(--accent)" }}>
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
