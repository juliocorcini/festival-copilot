/**
 * São Paulo rail route diagram for guide articles.
 *
 * PRIMARY: Linear route graphic (GRU→Luz→Paulista or Luz hub) — clear,
 * mobile-friendly, matches PDF p.24 style.
 * SECONDARY (expandable): Full network schematic with all lines.
 *
 * Visual reference: PDF pages 24-25.
 */
import { useMemo, useState } from "react";

export type RouteType = "gru-paulista" | "luz-transfer" | "none";

// ---------------------------------------------------------------------------
// Route step definitions
// ---------------------------------------------------------------------------

interface RouteStep {
  station: string;
  stationPt: string;
  /** Line segment AFTER this station (null for last). */
  line: string | null;
  linePt: string | null;
  color: string | null;
  icon?: string;
}

const GRU_PAULISTA_STEPS: RouteStep[] = [
  { station: "GRU Airport", stationPt: "Aeroporto GRU", line: "Airport Express", linePt: "Expresso Aeroporto", color: "#006633", icon: "flight" },
  { station: "Luz", stationPt: "Luz", line: "Line 4 Yellow", linePt: "Linha 4 Amarela", color: "#FFD700", icon: "transfer_within_a_station" },
  { station: "República", stationPt: "República", line: null, linePt: null, color: "#FFD700" },
  { station: "Paulista", stationPt: "Paulista", line: null, linePt: null, color: null, icon: "place" },
];

const LUZ_TRANSFER_STEPS: RouteStep[] = [
  { station: "Airport Express", stationPt: "Expresso Aeroporto", line: null, linePt: null, color: "#006633", icon: "flight" },
  { station: "Luz", stationPt: "Luz", line: null, linePt: null, color: null, icon: "transfer_within_a_station" },
  { station: "Line 1 Blue", stationPt: "Linha 1 Azul", line: null, linePt: null, color: "#0455A1", icon: "subway" },
  { station: "Line 4 Yellow", stationPt: "Linha 4 Amarela", line: null, linePt: null, color: "#FFD700", icon: "subway" },
];

// ---------------------------------------------------------------------------
// Full network data (for expandable section)
// ---------------------------------------------------------------------------

interface StationDef {
  name: string;
  x: number;
  y: number;
}

const NET_STATIONS: Record<string, StationDef> = {
  gru:          { name: "GRU Airport",     x: 50,  y: 15  },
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

interface LineDef {
  id: string;
  name: string;
  namePt: string;
  color: string;
  stationIds: string[];
  dashed?: boolean;
}

const NET_LINES: LineDef[] = [
  { id: "exp", name: "Airport Express", namePt: "Expresso Aeroporto", color: "#006633", stationIds: ["gru", "luz"], dashed: true },
  { id: "L1", name: "Line 1 Blue", namePt: "Linha 1 Azul", color: "#0455A1", stationIds: ["tucuruvi", "port-tiete", "luz", "republica", "se", "liberdade", "paraiso", "jabaquara"] },
  { id: "L2", name: "Line 2 Green", namePt: "Linha 2 Verde", color: "#007E5E", stationIds: ["v-madalena", "consolacao", "trianon", "paraiso", "v-prudente"] },
  { id: "L4", name: "Line 4 Yellow", namePt: "Linha 4 Amarela", color: "#FFD700", stationIds: ["luz", "republica", "paulista", "oscar-f", "fradique", "faria-lima", "pinheiros", "v-sonia"] },
  { id: "L9", name: "Line 9 Emerald", namePt: "Linha 9 Esmeralda", color: "#00A88F", stationIds: ["osasco", "pinheiros"] },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  route: RouteType;
  lang: "en" | "pt";
}

export function MetroDiagram({ route, lang }: Props): JSX.Element {
  const [showNetwork, setShowNetwork] = useState(false);
  const steps = route === "gru-paulista" ? GRU_PAULISTA_STEPS : LUZ_TRANSFER_STEPS;
  const isHub = route === "luz-transfer";

  return (
    <div className="guide-visual metro-diagram" data-testid="guide-visual-metro">
      {/* PRIMARY: Linear route graphic */}
      {isHub ? (
        <HubDiagram steps={steps} lang={lang} />
      ) : (
        <LinearRoute steps={steps} lang={lang} />
      )}

      {/* Expandable full network */}
      <button
        onClick={() => setShowNetwork(!showNetwork)}
        className="btn btn-ghost"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          width: "100%",
          justifyContent: "center",
          padding: "10px 14px",
          minHeight: 44,
          marginTop: 12,
          fontSize: 12,
          color: "var(--muted)",
          border: "1px solid var(--border)",
          borderRadius: 10,
        }}
      >
        <span className="ms" style={{ fontSize: 16 }}>
          {showNetwork ? "expand_less" : "expand_more"}
        </span>
        {showNetwork
          ? lang === "pt" ? "Ocultar rede completa" : "Hide full network"
          : lang === "pt" ? "Ver rede completa" : "Show full network"}
      </button>

      {showNetwork && <NetworkDiagram route={route} lang={lang} />}

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Diagrama esquemático. Consulte o mapa oficial do Metrô/CPTM para posições e horários."
          : "Schematic diagram. Check the official Metro/CPTM map for positions and schedules."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Linear route — the primary visual (gru-paulista)
// ---------------------------------------------------------------------------

function LinearRoute({ steps, lang }: { steps: RouteStep[]; lang: "en" | "pt" }): JSX.Element {
  return (
    <div style={{ padding: "4px 0" }}>
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        return (
          <div key={i}>
            {/* Station */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0" }}>
              {/* Dot */}
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: step.color ?? "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {step.icon && (
                  <span className="ms" style={{ fontSize: 16, color: "#fff" }}>{step.icon}</span>
                )}
              </div>
              {/* Name */}
              <span style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>
                {lang === "pt" ? step.stationPt : step.station}
              </span>
            </div>

            {/* Connecting line segment (if not last) */}
            {!isLast && step.line && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "2px 0 2px 13px",
                }}
              >
                {/* Vertical bar */}
                <div
                  style={{
                    width: 3,
                    height: 28,
                    background: step.color ?? "var(--border)",
                    borderRadius: 2,
                    flexShrink: 0,
                  }}
                />
                {/* Line name */}
                <span style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
                  {lang === "pt" ? step.linePt : step.line}
                </span>
              </div>
            )}

            {/* Connecting line without label (between República and Paulista) */}
            {!isLast && !step.line && i < steps.length - 1 && (
              <div style={{ padding: "0 0 0 13px" }}>
                <div
                  style={{
                    width: 3,
                    height: 12,
                    background: steps[i + 1].color ?? "var(--border)",
                    borderRadius: 2,
                  }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hub diagram — for luz-transfer (shows Luz as central transfer point)
// ---------------------------------------------------------------------------

function HubDiagram({ steps, lang }: { steps: RouteStep[]; lang: "en" | "pt" }): JSX.Element {
  const hub = steps[1]; // Luz
  const connections = [steps[0], steps[2], steps[3]]; // Express, L1, L4

  return (
    <div style={{ textAlign: "center", padding: "8px 0" }}>
      {/* Hub station */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: "var(--accent)",
          margin: "0 auto 12px",
        }}
      >
        <span className="ms" style={{ fontSize: 28, color: "var(--bg)" }}>
          {hub.icon ?? "hub"}
        </span>
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 16 }}>
        {lang === "pt" ? hub.stationPt : hub.station}
      </div>

      {/* Connected lines */}
      <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
        {connections.map((conn, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              borderRadius: 10,
              borderLeft: `3px solid ${conn.color ?? "var(--border)"}`,
              minWidth: 90,
            }}
          >
            {conn.icon && (
              <span className="ms" style={{ fontSize: 18, color: conn.color ?? "var(--muted)" }}>
                {conn.icon}
              </span>
            )}
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
              {lang === "pt" ? conn.stationPt : conn.station}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full network (expandable) — secondary detail
// ---------------------------------------------------------------------------

function NetworkDiagram({ route, lang }: { route: RouteType; lang: "en" | "pt" }): JSX.Element {
  const highlightSet = useMemo(() => {
    if (route === "gru-paulista") return new Set(["gru", "luz", "republica", "paulista"]);
    if (route === "luz-transfer") return new Set(["gru", "port-tiete", "luz", "republica", "paulista"]);
    return new Set<string>();
  }, [route]);

  const transfers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const line of NET_LINES) {
      for (const sid of line.stationIds) {
        counts.set(sid, (counts.get(sid) ?? 0) + 1);
      }
    }
    const t = new Set<string>();
    counts.forEach((c, sid) => { if (c > 1) t.add(sid); });
    return t;
  }, []);

  const edges = useMemo(() => {
    const result: { fromId: string; toId: string; color: string; dashed: boolean }[] = [];
    for (const line of NET_LINES) {
      for (let i = 1; i < line.stationIds.length; i++) {
        result.push({ fromId: line.stationIds[i - 1], toId: line.stationIds[i], color: line.color, dashed: !!line.dashed });
      }
    }
    return result;
  }, []);

  const SCALE = 1.4;
  const PAD = 22;
  const allX = Object.values(NET_STATIONS).map((s) => s.x);
  const allY = Object.values(NET_STATIONS).map((s) => s.y);
  const maxRawX = Math.max(...allX);
  const svgW = maxRawX * SCALE + PAD * 2 + 80;
  const svgH = Math.max(...allY) * SCALE + PAD * 2 + 20;

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", borderRadius: 10 }}>
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          width="100%"
          style={{ display: "block", minWidth: 300, maxWidth: 500 }}
          role="img"
          aria-label={lang === "pt" ? "Rede esquemática do metrô de São Paulo" : "São Paulo metro schematic network"}
        >
          {edges.map((e, i) => {
            const from = NET_STATIONS[e.fromId];
            const to = NET_STATIONS[e.toId];
            if (!from || !to) return null;
            const x1 = from.x * SCALE + PAD;
            const y1 = from.y * SCALE + PAD;
            const x2 = to.x * SCALE + PAD;
            const y2 = to.y * SCALE + PAD;
            const isHL = highlightSet.has(e.fromId) && highlightSet.has(e.toId);
            return (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={e.color} strokeWidth={isHL ? 4.5 : 2.5} strokeLinecap="round"
                strokeDasharray={e.dashed ? "7 4" : undefined} opacity={isHL ? 1 : 0.4} />
            );
          })}

          {Object.entries(NET_STATIONS).map(([sid, s]) => {
            const cx = s.x * SCALE + PAD;
            const cy = s.y * SCALE + PAD;
            const isHL = highlightSet.has(sid);
            const isTr = transfers.has(sid);
            const r = isTr ? 6 : 4;
            const goLeft = s.x > maxRawX * 0.65;
            return (
              <g key={sid}>
                {isTr && <circle cx={cx} cy={cy} r={r + 2.5} fill="var(--bg)" stroke={isHL ? "var(--accent)" : "var(--ink)"} strokeWidth={1.2} />}
                <circle cx={cx} cy={cy} r={r} fill={isHL ? "var(--accent)" : "var(--ink)"} stroke={isHL ? "var(--accent)" : "var(--bg)"} strokeWidth={1.5} />
                <text x={goLeft ? cx - 9 : cx + 9} y={cy + 1} dominantBaseline="central" textAnchor={goLeft ? "end" : "start"}
                  fill={isHL ? "var(--accent)" : "var(--muted)"} fontSize={isHL ? 9 : 8} fontWeight={isHL ? 700 : 400}
                  fontFamily="'Albert Sans', system-ui, sans-serif">
                  {s.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        {NET_LINES.map((line) => (
          <div key={line.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10, color: "var(--muted)" }}>
            <span style={{ width: 12, height: 3, borderRadius: 1, background: line.color, display: "inline-block" }} />
            {lang === "pt" ? line.namePt : line.name}
          </div>
        ))}
      </div>
    </div>
  );
}
