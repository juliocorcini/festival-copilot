/**
 * Rail route diagram for the "cgh-rail" article.
 *
 * Shows Line 17 Ouro from Congonhas + 3 destination branches.
 * Data from approved cgh-rail article (s035, s038, s040).
 * Visual reference: PDF page 26.
 */

interface RouteStep {
  station: string;
  stationPt: string;
  line: string | null;
  linePt: string | null;
  color: string;
  icon?: string;
}

interface DestinationBranch {
  nameEn: string;
  namePt: string;
  color: string;
  icon: string;
  steps: RouteStep[];
}

const BRANCHES: DestinationBranch[] = [
  {
    nameEn: "Berrini / Pinheiros",
    namePt: "Berrini / Pinheiros",
    color: "#9B9B6F",   // L9 Esmeralda
    icon: "business",
    steps: [
      { station: "Line 17 → Morumbi", stationPt: "Linha 17 → Morumbi", line: "Line 9 Esmeralda", linePt: "Linha 9 Esmeralda", color: "#9B9B6F" },
      { station: "Berrini or Pinheiros", stationPt: "Berrini ou Pinheiros", line: "Line 4 (Faria Lima)", linePt: "Linha 4 (Faria Lima)", color: "#FFD700" },
    ],
  },
  {
    nameEn: "Moema / Centre",
    namePt: "Moema / Centro",
    color: "#9B59B6",   // L5 Lilás
    icon: "location_city",
    steps: [
      { station: "Campo Belo → Line 5 Lilás", stationPt: "Campo Belo → Linha 5 Lilás", line: "towards Chácara Klabin", linePt: "sentido Chácara Klabin", color: "#9B59B6" },
      { station: "Santa Cruz → Line 1", stationPt: "Santa Cruz → Linha 1", line: "towards Tucuruvi (Sé / Luz)", linePt: "sentido Tucuruvi (Sé / Luz)", color: "#0455A1" },
    ],
  },
  {
    nameEn: "Paulista / MASP",
    namePt: "Paulista / MASP",
    color: "#008060",   // L2 Verde
    icon: "museum",
    steps: [
      { station: "Line 5 → Chácara Klabin", stationPt: "Linha 5 → Chácara Klabin", line: "Line 2 Verde", linePt: "Linha 2 Verde", color: "#008060" },
      { station: "Trianon-Masp or Consolação", stationPt: "Trianon-Masp ou Consolação", line: null, linePt: null, color: "#008060" },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function CghRailDiagram({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual cgh-rail-diagram" data-testid="guide-visual-cgh-rail">
      {/* Origin: CGH + Line 17 */}
      <div style={{ textAlign: "center", marginBottom: 16 }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 48,
            height: 48,
            borderRadius: "50%",
            background: "#FFD700",
            margin: "0 auto 8px",
          }}
        >
          <span className="ms" style={{ fontSize: 24, color: "#1a1a1a" }}>flight</span>
        </div>
        <div style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>
          {lang === "pt" ? "Congonhas (CGH)" : "Congonhas (CGH)"}
        </div>
        <div style={{ fontSize: 12, color: "#FFD700", fontWeight: 600, marginTop: 2 }}>
          {lang === "pt" ? "Linha 17 Ouro" : "Line 17 Gold"}
        </div>
      </div>

      {/* Destination branches */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {BRANCHES.map((branch, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: `3px solid ${branch.color}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span className="ms" style={{ fontSize: 20, color: branch.color }}>{branch.icon}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                {lang === "pt" ? branch.namePt : branch.nameEn}
              </span>
            </div>

            {branch.steps.map((step, j) => (
              <div key={j} style={{ paddingLeft: 28 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: step.color,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>
                    {lang === "pt" ? step.stationPt : step.station}
                  </span>
                </div>
                {step.line && (
                  <div style={{ paddingLeft: 14, marginBottom: 4 }}>
                    <span style={{ fontSize: 11, color: "var(--muted)", fontStyle: "italic" }}>
                      {lang === "pt" ? step.linePt : step.line}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Operating hours callout */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 10, borderLeft: "3px solid var(--accent)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>schedule</span>
          {lang === "pt"
            ? "Horário experimental: 06:00–22:00, seg–sáb. Confira domingos e feriados. Tenha um app de corrida pronto."
            : "Trial schedule: 06:00–22:00, Mon–Sat. Check again for Sunday and holidays. Have a ride app ready."}
        </p>
      </div>

      {/* Disclaimer */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Diagrama esquemático. Consulte o mapa oficial para posições e horários."
          : "Schematic diagram. Check the official map for positions and schedules."}
      </p>
    </div>
  );
}
