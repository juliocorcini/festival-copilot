/**
 * Regional cartographic locator, not a route planner.
 * Land: Natural Earth 1:10m public-domain land polygons (v5.1.1), clipped to
 * the view and simplified at 0.4 SVG units:
 * https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/
 * https://www.naturalearthdata.com/about/terms-of-use/
 *
 * Geographic reference points: IBGE municipal seats (rounded to two decimals),
 * DECEA AISWEB (SBGR, SBSP, SBKP) and on-site Parque Maeda helipad (SDEX).
 * The venue point is approximate, not an entrance, itinerary, or stage.
 */
import { useId } from "react";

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

// Natural Earth 1:10m urban areas, cropped to the same frame. Generalized, not municipal boundaries.
const URBAN_PATH = "M 0.0,0.0 L 3.6,0.0 L 0.0,0.8 Z M 254.4,56.4 L 245.7,54.8 L 242.5,49.0 L 243.3,41.2 L 246.6,33.7 L 253.1,35.6 L 256.6,41.7 L 257.0,49.5 Z M 25.3,64.0 L 19.9,62.3 L 18.7,56.2 L 28.2,53.5 Z M 182.2,67.7 L 176.4,67.7 L 174.3,62.5 L 175.4,57.1 L 179.7,53.5 L 186.8,53.5 L 187.0,60.1 L 185.6,65.0 Z M 244.3,98.2 L 234.9,98.7 L 225.8,96.0 L 227.1,90.4 L 230.6,87.0 L 235.5,85.4 L 241.4,84.7 L 241.4,82.0 L 238.3,75.8 L 238.8,73.4 L 240.5,71.2 L 237.3,67.6 L 236.2,62.0 L 244.0,62.0 L 245.3,66.0 L 246.6,79.0 L 248.6,82.4 L 250.8,84.4 L 257.0,87.5 L 252.3,94.5 Z M 97.7,73.9 L 101.0,76.2 L 99.4,84.7 L 94.7,91.1 L 88.6,94.2 L 82.8,93.2 L 84.2,89.7 L 84.3,79.7 L 85.4,76.2 L 90.6,76.2 L 95.0,73.9 Z M 163.4,90.4 L 166.3,91.9 L 173.8,91.7 L 179.0,93.2 L 180.6,95.7 L 182.2,104.1 L 184.2,107.4 L 186.4,107.9 L 194.6,107.4 L 198.2,109.8 L 199.8,110.2 L 199.8,118.7 L 194.4,121.5 L 192.0,121.5 L 190.6,119.2 L 186.8,118.7 L 182.7,120.2 L 177.0,124.0 L 173.8,124.4 L 172.4,122.0 L 169.8,121.1 L 167.6,119.2 L 163.4,118.7 L 158.2,110.2 L 155.3,109.3 L 149.8,109.0 L 147.8,107.4 L 150.3,96.1 L 152.1,92.1 L 156.8,89.9 L 158.2,87.5 L 161.6,88.2 Z M 77.6,135.7 L 71.5,135.2 L 65.8,127.3 L 59.4,127.2 L 59.6,123.2 L 61.0,120.4 L 63.5,118.9 L 67.2,118.7 L 67.5,114.1 L 64.8,108.5 L 64.6,104.5 L 67.4,102.6 L 71.1,101.7 L 80.2,101.7 L 82.1,113.5 L 80.9,117.3 L 75.0,118.7 L 76.2,123.9 L 78.7,127.6 L 80.1,131.1 Z M 205.0,124.4 L 206.4,125.3 L 209.1,125.4 L 214.2,134.4 L 214.8,138.3 L 212.8,144.2 L 208.0,150.1 L 207.6,149.9 L 207.6,151.5 L 210.2,152.7 L 212.8,155.5 L 212.6,158.0 L 210.2,162.4 L 210.2,164.0 L 212.7,167.8 L 215.9,171.3 L 220.9,173.3 L 228.4,172.5 L 229.7,171.8 L 231.0,169.7 L 236.2,169.7 L 238.8,164.0 L 242.3,163.0 L 248.6,162.7 L 251.8,161.2 L 254.4,158.3 L 262.3,161.9 L 264.8,161.2 L 264.8,158.3 L 267.4,158.3 L 270.2,154.6 L 272.0,153.4 L 275.2,152.7 L 274.8,153.2 L 277.8,155.5 L 288.2,155.5 L 290.2,157.0 L 290.8,158.3 L 294.4,157.3 L 299.8,153.6 L 303.8,152.7 L 306.1,158.1 L 309.0,175.4 L 318.3,187.2 L 319.4,192.3 L 320.0,191.8 L 320.0,203.0 L 315.4,202.7 L 311.6,203.7 L 311.6,206.5 L 306.4,206.5 L 302.6,209.8 L 301.2,209.4 L 301.2,206.5 L 295.8,204.6 L 296.0,203.7 L 294.2,204.9 L 290.8,209.4 L 285.6,212.2 L 284.2,215.4 L 283.0,226.3 L 284.4,228.9 L 287.9,229.5 L 291.0,231.3 L 290.8,237.7 L 288.5,243.5 L 286.1,246.9 L 283.0,249.0 L 280.1,249.4 L 278.9,247.7 L 277.8,243.4 L 272.9,242.3 L 272.6,240.5 L 270.7,241.0 L 267.4,246.2 L 259.6,246.2 L 251.8,253.2 L 249.2,254.7 L 243.9,255.4 L 238.6,254.9 L 233.9,253.7 L 231.0,251.8 L 227.9,243.2 L 225.8,240.5 L 224.5,241.2 L 222.8,246.9 L 223.2,249.0 L 225.8,249.0 L 225.4,250.7 L 223.2,251.8 L 223.2,257.5 L 218.0,260.3 L 216.9,262.8 L 212.6,263.8 L 210.6,265.2 L 207.6,271.7 L 204.0,269.9 L 202.6,266.4 L 203.1,261.9 L 210.2,237.7 L 204.2,239.7 L 194.6,254.7 L 189.4,251.8 L 184.2,246.2 L 182.1,244.8 L 171.2,240.5 L 173.9,230.0 L 173.8,226.3 L 171.4,221.3 L 166.9,218.6 L 160.7,217.6 L 153.0,217.9 L 152.7,214.6 L 154.6,212.2 L 158.2,209.3 L 156.9,205.8 L 145.2,198.0 L 145.2,194.6 L 146.7,192.5 L 153.0,186.7 L 153.0,181.0 L 154.7,180.6 L 160.8,181.0 L 159.0,172.7 L 160.8,169.7 L 169.0,170.0 L 178.6,177.9 L 186.8,178.2 L 187.0,171.6 L 180.3,166.1 L 179.0,161.2 L 183.8,160.9 L 192.0,166.8 L 193.7,165.8 L 194.6,158.3 L 198.1,144.8 L 197.2,138.5 L 194.6,135.9 L 191.4,135.6 L 189.1,134.6 L 189.4,130.0 L 191.1,131.4 L 193.4,131.8 L 195.7,131.4 L 197.2,130.0 L 197.9,123.0 L 199.8,120.6 L 205.0,121.5 Z M 241.4,147.0 L 238.0,145.5 L 236.6,142.5 L 236.9,138.9 L 238.8,135.7 L 241.3,135.8 L 246.6,138.5 L 245.5,140.9 L 242.3,144.5 Z M 49.2,194.0 L 49.0,195.2 L 46.4,195.2 L 42.9,199.5 L 38.5,202.4 L 36.4,202.4 L 28.2,198.0 L 23.0,198.0 L 23.0,195.2 L 17.8,192.4 L 17.7,189.9 L 20.4,183.8 L 21.8,175.3 L 24.0,171.4 L 29.5,169.2 L 31.8,167.3 L 41.2,164.0 L 42.5,161.5 L 49.0,161.2 L 49.0,164.0 L 53.1,166.9 L 53.2,168.9 L 49.0,178.2 L 49.6,182.4 L 51.2,186.8 L 49.0,189.5 Z M 98.4,191.8 L 98.4,192.3 L 106.5,190.0 L 110.4,190.1 L 114.0,192.4 L 113.1,195.1 L 111.3,196.4 L 102.6,199.5 L 99.8,199.8 L 97.0,198.5 L 93.2,195.2 L 95.8,189.5 L 97.1,189.8 Z M 287.5,293.3 L 295.3,294.9 L 302.0,295.2 L 302.5,298.5 L 306.0,303.0 L 308.5,308.3 L 308.5,311.3 L 296.9,306.0 L 293.6,306.2 L 291.2,309.0 L 289.1,308.0 L 283.2,307.2 L 278.4,300.2 L 281.6,298.8 L 284.7,300.3 L 285.9,297.3 L 284.7,293.3 Z M 276.8,301.1 L 280.1,309.0 L 288.6,309.9 L 289.7,311.6 L 289.7,317.7 L 288.8,319.9 L 286.1,320.0 L 285.1,317.8 L 281.6,315.9 L 274.1,320.0 L 251.6,320.0 L 254.7,318.8 L 260.0,318.5 L 262.2,317.0 L 262.7,315.0 L 261.7,313.2 L 259.6,311.3 L 260.7,308.4 L 266.1,302.9 L 268.8,301.5 L 272.9,301.3 L 272.6,298.7 Z M 314.2,302.8 L 320.0,303.2 L 320.0,311.2 L 317.6,312.6 L 314.1,316.3 L 309.5,319.0 L 302.5,317.8 L 304.3,314.0 L 310.1,311.8 L 312.1,309.0 L 311.9,305.4 L 308.2,299.9 L 307.0,296.0 L 314.2,300.0 Z M 281.3,296.0 L 280.9,296.8 L 272.6,295.4 L 270.3,281.9 L 272.2,279.4 L 275.0,279.2 L 281.8,287.2 L 286.0,288.1 L 286.1,289.2 L 283.9,291.4 L 281.0,292.2 L 280.7,294.1 Z M 120.9,0.0 L 124.0,4.0 L 131.0,6.8 L 133.2,12.8 L 136.0,13.0 L 137.4,13.9 L 137.4,19.5 L 140.2,24.6 L 142.2,26.9 L 145.2,28.0 L 147.8,28.0 L 147.1,32.8 L 145.2,36.5 L 142.6,36.5 L 143.8,39.2 L 148.6,44.8 L 150.4,47.9 L 149.5,61.6 L 150.4,64.8 L 153.0,64.9 L 150.3,71.7 L 150.7,75.3 L 155.6,76.2 L 153.4,80.1 L 149.8,80.4 L 134.8,70.6 L 135.3,68.5 L 139.0,64.3 L 140.0,62.0 L 138.7,58.5 L 132.2,61.4 L 132.2,56.4 L 133.3,54.1 L 134.2,53.1 L 134.8,53.5 L 133.6,51.9 L 130.4,49.9 L 129.6,47.9 L 124.0,49.6 L 121.1,54.2 L 116.6,64.9 L 112.0,65.5 L 107.9,62.5 L 96.4,49.2 L 95.2,45.6 L 98.4,42.2 L 96.8,38.3 L 93.1,36.7 L 82.8,36.5 L 82.7,33.1 L 88.0,28.0 L 89.1,19.0 L 90.6,16.7 L 86.3,16.4 L 81.2,19.3 L 77.6,19.5 L 74.8,14.8 L 67.4,7.3 L 64.6,2.5 L 41.2,2.5 L 39.8,0.0 Z";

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
      {point.type === "venue" && <text x={point.lx} y={point.ly+14} fontSize={12.5} fontWeight={600}
        fill={venue} fontFamily="'Albert Sans', system-ui, sans-serif">{lang === "pt" ? "Festival • Itu" : "Festival • Itu"}</text>}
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
        <path data-testid="regional-urban-areas" d={URBAN_PATH} fill="#a8b8a3" opacity={0.8} />
        {/* Real geographic reference grid, not transport lines. */}
        {[-47.5, -47, -46.5].map((lon) => {
          const { x } = projectRegion(TOP_LAT, lon);
          return <line key={lon} x1={x} x2={x} y1={0} y2={HEIGHT} stroke="#84987e" strokeOpacity={0.18} strokeDasharray="2 4" />;
        })}
        {[-23, -23.5, -24].map((lat) => {
          const { y } = projectRegion(lat, LEFT_LON);
          return <line key={lat} x1={0} x2={WIDTH} y1={y} y2={y} stroke="#84987e" strokeOpacity={0.18} strokeDasharray="2 4" />;
        })}
        <text x={14} y={18} fill={muted} fontSize={10.5} fontWeight={700} letterSpacing={1} fontFamily="system-ui, sans-serif">
          {pt ? "ESTADO DE SÃO PAULO • BRASIL" : "SÃO PAULO STATE • BRAZIL"}
        </text>
        {/* North indicator and 20 km scale, based on the same corrected projection. */}
        <g transform="translate(297 23)" fill={ink} stroke={ink}>
          <path d="M0,5 L-5,14 L-1,12 L-1,27 L1,27 L1,12 L5,14 Z" stroke="none" />
          <text y={1} fontSize={11} fontWeight={700} textAnchor="middle" stroke="none">N</text>
        </g>
        {REGIONAL_POINTS.map((point) => <Marker key={point.id} point={point} lang={lang} />)}
        <text x={293} y={302} textAnchor="end" fill="#2f6773" fontSize={12} fontStyle="italic" fontFamily="system-ui, sans-serif">
          {pt ? "Oceano Atlântico" : "Atlantic Ocean"}
        </text>
        <g transform="translate(16 295)" stroke={ink} fill={ink}>
          <path d={`M0,-3 V3 M0,0 H${REGIONAL_SCALE_20KM} M${REGIONAL_SCALE_20KM},-3 V3`} strokeWidth={1.7} fill="none" />
          <text x={0} y={16} fontSize={11.5} stroke="none" fontFamily="system-ui, sans-serif">0</text>
          <text x={REGIONAL_SCALE_20KM} y={16} fontSize={11.5} textAnchor="middle" stroke="none" fontFamily="system-ui, sans-serif">20 km</text>
        </g>
      </svg>
      <figcaption id={captionId} style={{ color: "#3d4940", fontSize: 13, lineHeight: 1.45, padding: "9px 3px 0" }}>
        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap", justifyContent: "center", marginBottom: 8, fontSize: 12.5, fontWeight: 650 }}>
          <span><span aria-hidden="true" style={{ color: venue }}>● </span>{pt ? "Festival" : "Festival venue"}</span>
          <span><span aria-hidden="true" style={{ color: airport }}>✈ </span>{pt ? "Aeroporto" : "Airport"}</span>
          <span><span aria-hidden="true" style={{ color: ink }}>● </span>{pt ? "Cidade" : "City"}</span>
          <span><span aria-hidden="true" style={{ color: "#61785f" }}>■ </span>{pt ? "Área urbana" : "Urban area"}</span>
        </div>
        <p style={{ margin: "0 0 8px", fontWeight: 600 }}>{description}</p>
        <dl style={{ margin: "0 0 8px", display: "grid", gridTemplateColumns: "max-content 1fr", gap: "4px 8px" }}>
          <dt><strong>GRU</strong></dt><dd style={{ margin: 0 }}>{pt ? "Aeroporto Internacional de São Paulo–Guarulhos" : "São Paulo–Guarulhos International Airport"}</dd>
          <dt><strong>CGH</strong></dt><dd style={{ margin: 0 }}>{pt ? "Aeroporto de São Paulo–Congonhas" : "São Paulo–Congonhas Airport"}</dd>
          <dt><strong>VCP</strong></dt><dd style={{ margin: 0 }}>{pt ? "Aeroporto Internacional de Viracopos (Campinas)" : "Viracopos International Airport (Campinas)"}</dd>
        </dl>
        <div style={{ fontSize: 11.5 }}>
          {pt ? "Localizações aproximadas e áreas urbanas generalizadas. Sem rotas rodoviárias." : "Approximate locations and generalized urban areas. Road routes are not shown."}{" "}
          {pt ? "Fontes:" : "Sources:"}{" "}
          <a href={SOURCE.naturalEarth} target="_blank" rel="noreferrer">Natural Earth</a>,{" "}
          <a href={SOURCE.ibge} target="_blank" rel="noreferrer">IBGE</a>,{" "}
          <a href={SOURCE.air + "SDEX"} target="_blank" rel="noreferrer">DECEA</a>.
        </div>
      </figcaption>
    </figure>
  );
}
