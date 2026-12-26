/**
 * Regional cartographic locator, not a route planner.
 * Base layer: actual ESA WorldCover 2021 land-cover mosaic (CC BY 4.0).
 * Fallback coast: Natural Earth 1:10m public-domain land polygons (v5.1.1), clipped to
 * the view and simplified at 0.4 SVG units:
 * https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/
 * https://www.naturalearthdata.com/about/terms-of-use/
 *
 * Geographic reference points: IBGE municipal seats (rounded to two decimals),
 * DECEA AISWEB (SBGR, SBSP, SBKP) and on-site Parque Maeda helipad (SDEX).
 * The venue point is approximate, not an entrance, itinerary, or stage.
 */
import { useId } from "react";
import { REGIONAL_LANDCOVER_DATA_URI, REGIONAL_LANDCOVER_LEGEND } from "./regionalLandcover2021";

const HEIGHT = 320;
const WIDTH = 320;
const REF_LAT = -23.4;
const TOP_LAT = -22.77;
const LEFT_LON = -47.61;
const Y_PER_DEG = 255;
const X_PER_DEG = Y_PER_DEG * Math.cos(REF_LAT * Math.PI / 180);
export const REGIONAL_SCALE_20KM = 20 * Y_PER_DEG / 111.195;

/** Equirectangular projection with longitude corrected at the region latitude. */
export function projectRegion(lat: number, lon: number): { x: number; y: number } {
  return { x: (lon - LEFT_LON) * X_PER_DEG, y: (TOP_LAT - lat) * Y_PER_DEG };
}

// Actual coastal outline; background sea is drawn first. No invented roads,
// area ellipses or routes. Geographic frame: -47.61° to ~-46.24°; -22.77° to ~-24.02°.
const LAND_PATH = "M 0.0,320.0 L 0.0,0.0 L 320.0,0.0 L 320.0,311.2 L 317.6,312.6 L 314.1,316.3 L 309.5,319.0 L 302.5,317.8 L 304.3,314.0 L 310.1,311.8 L 312.1,309.0 L 311.9,305.4 L 308.2,299.9 L 306.7,294.5 L 304.9,292.1 L 302.2,290.4 L 295.8,289.4 L 293.1,288.4 L 291.7,286.7 L 292.9,284.6 L 292.9,282.7 L 286.6,281.4 L 285.7,284.7 L 286.1,289.2 L 283.9,291.4 L 281.0,292.2 L 280.9,296.8 L 275.5,296.2 L 270.6,294.9 L 271.6,297.9 L 276.8,301.1 L 280.1,309.0 L 288.6,309.9 L 289.7,311.6 L 289.7,317.7 L 288.6,320.0 L 286.1,320.0 L 285.1,317.8 L 281.6,315.9 L 274.1,320.0 Z M 300.0,294.9 L 302.0,295.2 L 302.5,298.5 L 306.0,303.0 L 308.5,308.3 L 308.5,311.3 L 296.9,306.0 L 293.6,306.2 L 291.2,309.0 L 289.1,308.0 L 283.2,307.2 L 278.4,300.2 L 281.6,298.8 L 284.7,300.2 L 285.9,297.3 L 284.7,293.3 L 295.3,294.9 Z";

const SOURCE = {
  naturalEarth: "https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/",
  ibge: "https://geoftp.ibge.gov.br/cartas_e_mapas/mapas_municipais/colecao_de_mapas_municipais/2020/SP/",
  air: "https://aisweb.decea.mil.br/?i=aerodromos&codigo=",
};

type Point = {
  id: string; label: string; lat: number; lon: number;
  type: "city" | "airport" | "venue";
  lx: number; ly: number; anchor?: "start" | "end" | "middle";
  leader?: [number, number];
};

export const REGIONAL_POINTS: Point[] = [
  // Municipal seat positions from IBGE maps: Campinas 350950205, Itu 3523909,
  // Guarulhos 351880005, São Paulo 3550308. Source precision is intentionally rounded.
  { id: "campinas", label: "Campinas", lat: -22.90, lon: -47.06, type: "city", lx: 140, ly: 37 },
  // Viracopos ARP: 23°00'25"S 47°08'04"W (DECEA SBKP)
  { id: "vcp", label: "VCP", lat: -(23 + 25/3600), lon: -(47 + 8/60 + 4/3600), type: "airport", lx: 123, ly: 73 },
  { id: "itu", label: "Itu", lat: -23.27, lon: -47.29, type: "city", lx: 88, ly: 123 },
  // SDEX on-site reference: 23°20'21"S 47°20'51"W
  { id: "maeda", label: "Parque Maeda", lat: -(23+20/60+21/3600), lon: -(47+20/60+51/3600), type: "venue", lx: 16, ly: 168, leader: [57, 157] },
  { id: "sp", label: "São Paulo", lat: -23.55, lon: -46.64, type: "city", lx: 214, ly: 202, anchor: "end" },
  { id: "guarulhos", label: "Guarulhos", lat: -23.47, lon: -46.53, type: "city", lx: 202, ly: 151, leader: [241, 156] },
  // Guarulhos ARP: 23°26'08"S 46°28'23"W (DECEA SBGR)
  { id: "gru", label: "GRU", lat: -(23+26/60+8/3600), lon: -(46+28/60+23/3600), type: "airport", lx: 276, ly: 171 },
  // Congonhas ARP: 23°37'34"S 46°39'23"W (DECEA SBSP)
  { id: "cgh", label: "CGH", lat: -(23+37/60+34/3600), lon: -(46+39/60+23/3600), type: "airport", lx: 233, ly: 230 },
];

/** Spherical great-circle distance between the existing, approximate map reference points.
 * Mean Earth radius (IUGG): 6,371.0088 km. This is not driving distance/time.
 */
export function regionalDistanceKm(a: Pick<Point, "lat" | "lon">, b: Pick<Point, "lat" | "lon">): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  const bounded = Math.min(1, Math.max(0, h));
  return 2 * 6371.0088 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
}

const point = (id: string): Point => REGIONAL_POINTS.find(item => item.id === id)!;
export const MAEDA_DISTANCES = REGIONAL_POINTS
  .filter(item => item.id !== "maeda")
  .map(item => ({ id: item.id, km: regionalDistanceKm(point("maeda"), item) }))
  .sort((a,b) => a.km - b.km);
export const CITY_AIRPORT_DISTANCES = [
  { city: "campinas", airport: "vcp" },
  { city: "sp", airport: "cgh" },
  { city: "guarulhos", airport: "gru" },
].map(pair => ({ ...pair, km: regionalDistanceKm(point(pair.city), point(pair.airport)) }));

const DISTANCE_LABELS: Record<string, { pt: string; en: string }> = {
  itu: { pt: "Itu (centro)", en: "Itu (centre)" },
  vcp: { pt: "VCP · Viracopos", en: "VCP · Viracopos" },
  campinas: { pt: "Campinas (centro)", en: "Campinas (centre)" },
  sp: { pt: "São Paulo (centro)", en: "São Paulo (centre)" },
  cgh: { pt: "CGH · Congonhas", en: "CGH · Congonhas" },
  guarulhos: { pt: "Guarulhos (centro)", en: "Guarulhos (centre)" },
  gru: { pt: "GRU · Guarulhos", en: "GRU · Guarulhos" },
};
const formatKm = (km: number) => `≈ ${Math.round(km)} km`;

function RegionalDistances({ lang }: { lang: "en" | "pt" }): JSX.Element {
  const pt = lang === "pt";
  const maxKm = Math.max(...MAEDA_DISTANCES.map(item => item.km));
  const row = { display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "3px 10px", alignItems: "baseline" } as const;
  return (
    <section aria-label={pt ? "Distâncias aproximadas em linha reta" : "Approximate straight-line distances"} data-testid="regional-distances" style={{ margin: "0 0 14px", padding: 12, border: "1px solid #a7b09b", borderRadius: 12, background: "#f9f3e7" }}>
      <div style={{ fontSize: 15, fontWeight: 750, color: "#253027" }}>{pt ? "Distâncias em linha reta" : "Straight-line distances"}</div>
      <p style={{ margin: "4px 0 12px", fontSize: 12 }}>
        {pt ? "Estimativas entre os pontos do mapa, arredondadas em km. Não são distâncias rodoviárias nem tempos de viagem." : "Estimates between map points, rounded to km. Not road distances or travel times."}
      </p>
      <div data-testid="regional-distance-from-maeda">
        <div style={{ fontWeight: 750, margin: "0 0 8px", color: "#a4470e" }}>{pt ? "A partir do Parque Maeda" : "From Parque Maeda"}</div>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
          {MAEDA_DISTANCES.map(item => (
            <li key={item.id} data-testid={`regional-distance-maeda-${item.id}`} style={row}>
              <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{DISTANCE_LABELS[item.id][lang]}</span>
              <strong style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: "#253027" }}>{formatKm(item.km)}</strong>
              <span aria-hidden="true" style={{ gridColumn: "1 / -1", display: "block", height: 4, borderRadius: 4, background: "#e5dfce" }}>
                <span style={{ display: "block", height: "100%", borderRadius: 4, width: `${item.km / maxKm * 100}%`, background: point(item.id).type === "airport" ? "#527c8b" : "#84986d" }} />
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div data-testid="regional-distance-city-airport" style={{ borderTop: "1px solid #d2d3c1", marginTop: 12, paddingTop: 10 }}>
        <div style={{ fontWeight: 750, color: "#245c70", marginBottom: 6 }}>{pt ? "Cidade e aeroporto" : "City and airport"}</div>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 7 }}>
          {CITY_AIRPORT_DISTANCES.map(item => (
            <li key={item.airport} data-testid={`regional-distance-city-${item.airport}`} style={row}>
              <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{point(item.city).label} ↔ {point(item.airport).label}</span>
              <strong style={{ color: "#245c70", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{formatKm(item.km)}</strong>
            </li>
          ))}
        </ul>
      </div>
      <p style={{ margin: "9px 0 0", fontSize: 11.5 }}>{pt ? "Referências: pontos centrais aproximados das cidades (IBGE), aeródromos (DECEA) e ponto do Parque Maeda. Confira o trajeto real antes de viajar." : "References: approximate city centres (IBGE), aerodromes (DECEA) and the Parque Maeda reference point. Check your actual route before travelling."}</p>
    </section>
  );
}

const ink = "#253027";
const muted = "#526253";
const airport = "#245c70";
const venue = "#a4470e";
const land = "#e4ead8";
const ocean = "#c7e1e5";

function Marker({ point, lang }: { point: Point; lang: "en" | "pt" }): JSX.Element {
  const { x, y } = projectRegion(point.lat, point.lon);
  const color = point.type === "airport" ? airport : point.type === "venue" ? venue : ink;
  const label = point.id === "sp" ? (lang === "pt" ? "São Paulo (capital)" : "São Paulo (city)") : point.label;
  return (
    <g data-testid={`region-point-${point.id}`}>
      {point.leader && <path d={`M ${x},${y} L ${point.leader[0]},${point.leader[1]}`} fill="none" stroke={color} strokeWidth={1.1} />}
      {point.type === "airport" ? (
        <g transform={`translate(${x} ${y})`}>
          <circle r={6.2} fill={airport} stroke="white" strokeWidth={1.2} />
          <path d="M-4,1 L-1,-.3 L-1,-4 L1,-4 L1,-.3 L4,1 L4,2.4 L1,1.6 L1,4 L-1,4 L-1,1.6 L-4,2.4 Z" fill="white" />
        </g>
      ) : point.type === "venue" ? (
        <g transform={`translate(${x} ${y})`}>
          <circle r={10} fill="#f5b067" opacity={0.45} />
          <path d="M0,-7 A7,7 0 0 1 7,0 C7,4 0,10 0,10 C0,10 -7,4 -7,0 A7,7 0 0 1 0,-7" fill={venue} stroke="white" strokeWidth={1.4} />
          <circle cy={-1} r={2.6} fill="white" />
        </g>
      ) : <circle cx={x} cy={y} r={4.2} fill={ink} stroke="white" strokeWidth={1.2} />}
      <text x={point.lx} y={point.ly} textAnchor={point.anchor ?? "start"} fontSize={point.type === "venue" ? 15 : 13.5}
        fontWeight={700} fill={color} stroke={land} strokeWidth={2.8} strokeLinejoin="round" paintOrder="stroke"
        fontFamily="'Albert Sans', system-ui, sans-serif">{label}</text>
      {point.type === "venue" && <text x={point.lx} y={point.ly+22} fontSize={12.5} fontWeight={600}
        fill={venue} stroke={land} strokeWidth={2} paintOrder="stroke" fontFamily="'Albert Sans', system-ui, sans-serif">Festival</text>}
    </g>
  );
}

interface Props { lang: "en" | "pt"; }

export function BrazilSchematicMap({ lang }: Props): JSX.Element {
  const pt = lang === "pt";
  const captionId = useId();
  const description = pt
    ? "Parque Maeda fica em Itu, a noroeste da capital São Paulo. Campinas e Viracopos ficam ao norte; Guarulhos e GRU a nordeste da capital, Congonhas ao sul. A costa do Atlântico está a sudeste."
    : "Parque Maeda is in Itu, northwest of São Paulo city. Campinas and Viracopos are to the north, Guarulhos and GRU northeast of the city, and Congonhas to the south. The Atlantic coast lies southeast.";
  return (
    <figure className="journey-map-figure" data-testid="journey-regional-map" style={{ maxWidth: 400, marginInline: "auto" }}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="journey-map-svg" role="img"
        aria-label={pt ? "Mapa regional do estado de São Paulo" : "Regional map of São Paulo state"}
        aria-describedby={captionId} xmlns="http://www.w3.org/2000/svg">
        <desc>{description}</desc>
        <rect width={WIDTH} height={HEIGHT} fill={ocean} />
        <path data-testid="regional-land" d={LAND_PATH} fill={land} />
        {/* Historical WorldCover classes, not inferred geography. Bundled in this offline JS chunk. */}
        <image data-testid="regional-landcover" href={REGIONAL_LANDCOVER_DATA_URI} width={WIDTH} height={HEIGHT} preserveAspectRatio="none" aria-hidden="true" />
        {/* Real geographic reference grid, not transport lines. */}
        {[-47.5, -47, -46.5].map((lon) => {
          const { x } = projectRegion(TOP_LAT, lon);
          return <line key={lon} x1={x} x2={x} y1={0} y2={HEIGHT} stroke="#84987e" strokeOpacity={0.18} strokeDasharray="2 4" />;
        })}
        {[-23, -23.5, -24].map((lat) => {
          const { y } = projectRegion(lat, LEFT_LON);
          return <line key={lat} x1={0} x2={WIDTH} y1={y} y2={y} stroke="#84987e" strokeOpacity={0.18} strokeDasharray="2 4" />;
        })}
        <text x={14} y={18} fill={muted} fontSize={10.5} fontWeight={700} letterSpacing={1} stroke={land} strokeWidth={2} paintOrder="stroke" fontFamily="system-ui, sans-serif">
          {pt ? "ESTADO DE SÃO PAULO • BRASIL" : "SÃO PAULO STATE • BRAZIL"}
        </text>
        {/* North indicator and 20 km scale, based on the same corrected projection. */}
        <g transform="translate(297 23)" fill={ink} stroke={ink}>
          <path d="M0,5 L-5,14 L-1,12 L-1,27 L1,27 L1,12 L5,14 Z" stroke="none" />
          <text y={1} fontSize={11} fontWeight={700} textAnchor="middle" stroke="none">N</text>
        </g>
        {REGIONAL_POINTS.map((point) => <Marker key={point.id} point={point} lang={lang} />)}
        <text x={293} y={302} textAnchor="end" fill="#214e56" stroke={ocean} strokeWidth={2} paintOrder="stroke" fontSize={12} fontStyle="italic" fontFamily="system-ui, sans-serif">
          {pt ? "Oceano Atlântico" : "Atlantic Ocean"}
        </text>
        <g transform="translate(16 295)" stroke={ink} fill={ink}>
          <path d={`M0,-3 V3 M0,0 H${REGIONAL_SCALE_20KM} M${REGIONAL_SCALE_20KM},-3 V3`} strokeWidth={1.7} fill="none" />
          <text x={0} y={16} fontSize={11.5} stroke="none" fontFamily="system-ui, sans-serif">0</text>
          <text x={REGIONAL_SCALE_20KM} y={16} fontSize={11.5} textAnchor="middle" stroke="none" fontFamily="system-ui, sans-serif">20 km</text>
        </g>
      </svg>
      <figcaption style={{ color: "#3d4940", fontSize: 13, lineHeight: 1.45, padding: "9px 3px 0" }}>
        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", justifyContent: "center", marginBottom: 8, fontSize: 12.5, fontWeight: 650 }}>
          <span><span aria-hidden="true" style={{ color: venue }}>● </span>{pt ? "Festival" : "Festival venue"}</span>
          <span><span aria-hidden="true" style={{ color: airport }}>✈ </span>{pt ? "Aeroporto" : "Airport"}</span>
          <span><span aria-hidden="true" style={{ color: ink }}>● </span>{pt ? "Cidade" : "City"}</span>

        </div>
        <RegionalDistances lang={lang} />
        <div data-testid="regional-landcover-legend" style={{ margin: "0 0 10px" }}>
          <strong>{pt ? "Cobertura do solo (2021)" : "Land cover (2021)"}</strong>
          <ul style={{ listStyle: "none", padding: 0, margin: "5px 0", display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: "5px 8px", fontSize: 12 }}>
            {REGIONAL_LANDCOVER_LEGEND.map(item => (
              <li key={item.id} style={{ display: "flex", alignItems: "flex-start", gap: 5 }}>
                <span aria-hidden="true" style={{ width: 13, height: 13, marginTop: 2, flexShrink: 0, background: item.color, border: "1px solid #657062", borderRadius: 2 }} />
                {pt ? item.pt : item.en}
              </li>
            ))}
          </ul>
        </div>
        <p id={captionId} style={{ margin: "0 0 8px", fontWeight: 600 }}>{description}</p>
        <dl style={{ margin: "0 0 8px", display: "grid", gridTemplateColumns: "max-content 1fr", gap: "4px 8px" }}>
          <dt><strong>GRU</strong></dt><dd style={{ margin: 0 }}>{pt ? "Aeroporto Internacional de São Paulo–Guarulhos" : "São Paulo–Guarulhos International Airport"}</dd>
          <dt><strong>CGH</strong></dt><dd style={{ margin: 0 }}>{pt ? "Aeroporto de São Paulo–Congonhas" : "São Paulo–Congonhas Airport"}</dd>
          <dt><strong>VCP</strong></dt><dd style={{ margin: 0 }}>{pt ? "Aeroporto Internacional de Viracopos (Campinas)" : "Viracopos International Airport (Campinas)"}</dd>
        </dl>
        <div style={{ fontSize: 11.5 }}>
          {pt ? "Localizações aproximadas; cobertura do solo de 2021 com classes agrupadas e generalizadas. Cobertura arbórea não significa necessariamente floresta nativa. Não representa a condição em 2027. Sem rotas rodoviárias." : "Approximate locations; grouped and generalized 2021 land cover. Tree cover is not necessarily native forest. It does not represent conditions in 2027. Road routes are not shown."}{" "}
          {pt ? "Fontes:" : "Sources:"}{" "}
          <a href={SOURCE.naturalEarth} target="_blank" rel="noreferrer">Natural Earth</a>,{" "}
          <a href={SOURCE.ibge} target="_blank" rel="noreferrer">IBGE</a>,{" "}
          <a href={SOURCE.air + "SDEX"} target="_blank" rel="noreferrer">DECEA</a>.{" "}
          <a href="https://doi.org/10.5281/zenodo.7254221" target="_blank" rel="noreferrer">ESA WorldCover 2021 v200</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>).{" "}
          © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
        </div>
      </figcaption>
    </figure>
  );
}
