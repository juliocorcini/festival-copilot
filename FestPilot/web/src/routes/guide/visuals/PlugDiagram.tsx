/**
 * Plug type compatibility diagram for the "plugs" article.
 *
 * Shows SVG illustrations of the 4 relevant plug types (N, C, G, J)
 * with compatibility indicators for Brazilian Type N sockets.
 *
 * Data: from approved plugs.json with sources s026-s029.
 * Visual reference: PDF page 19.
 */

// ---------------------------------------------------------------------------
// Plug type definitions
// ---------------------------------------------------------------------------

interface PlugType {
  type: string;
  name: string;
  namePt: string;
  country: string;
  countryPt: string;
  fits: boolean;
  note: string;
  notePt: string;
  /** SVG pin description for the diagram */
  pins: "two-thin" | "two-thick" | "three-rect" | "three-round-brazil" | "three-round-swiss";
}

const PLUGS: PlugType[] = [
  {
    type: "N",
    name: "Type N",
    namePt: "Tipo N",
    country: "Brazil (standard)",
    countryPt: "Brasil (padrão)",
    fits: true,
    note: "2 or 3 round pins. The national standard.",
    notePt: "2 ou 3 pinos redondos. Padrão nacional.",
    pins: "three-round-brazil",
  },
  {
    type: "C",
    name: "Type C Europlug",
    namePt: "Tipo C Europlug",
    country: "Europe (slim 2-pin)",
    countryPt: "Europa (2 pinos finos)",
    fits: true,
    note: "Slim round pins fit Brazilian N sockets.",
    notePt: "Pinos redondos finos encaixam na tomada N.",
    pins: "two-thin",
  },
  {
    type: "G",
    name: "Type G",
    namePt: "Tipo G",
    country: "UK, Ireland",
    countryPt: "Reino Unido, Irlanda",
    fits: false,
    note: "3 rectangular pins — needs adapter.",
    notePt: "3 pinos retangulares — precisa de adaptador.",
    pins: "three-rect",
  },
  {
    type: "J",
    name: "Type J",
    namePt: "Tipo J",
    country: "Switzerland",
    countryPt: "Suíça",
    fits: false,
    note: "Ground pin in a different position — needs adapter.",
    notePt: "Pino terra em posição diferente — precisa de adaptador.",
    pins: "three-round-swiss",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function PlugDiagram({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual plug-diagram" data-testid="guide-visual-plugs">
      {/* Grid of plug types */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: 10,
        }}
      >
        {PLUGS.map((plug) => (
          <div
            key={plug.type}
            className="glass"
            style={{
              borderRadius: 12,
              padding: 14,
              textAlign: "center",
              border: plug.fits ? "1px solid rgba(45, 182, 166, 0.3)" : "1px solid var(--border)",
            }}
          >
            {/* Plug SVG */}
            <PlugSVG pins={plug.pins} fits={plug.fits} />

            {/* Type label */}
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginTop: 8 }}>
              {lang === "pt" ? plug.namePt : plug.name}
            </div>

            {/* Country */}
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
              {lang === "pt" ? plug.countryPt : plug.country}
            </div>

            {/* Compatibility badge */}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                marginTop: 8,
                padding: "4px 10px",
                borderRadius: 20,
                fontSize: 11,
                fontWeight: 600,
                background: plug.fits ? "rgba(45, 182, 166, 0.12)" : "rgba(245, 166, 35, 0.12)",
                color: plug.fits ? "#2db6a6" : "var(--accent)",
              }}
            >
              <span className="ms" style={{ fontSize: 14 }}>
                {plug.fits ? "check_circle" : "warning"}
              </span>
              {plug.fits
                ? lang === "pt" ? "Encaixa" : "Fits"
                : lang === "pt" ? "Adaptador" : "Adapter"}
            </div>

            {/* Note */}
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6, lineHeight: 1.3 }}>
              {lang === "pt" ? plug.notePt : plug.note}
            </div>
          </div>
        ))}
      </div>

      {/* Voltage warning */}
      <div
        className="glass"
        style={{ padding: "12px 14px", borderRadius: 10, marginTop: 12, borderLeft: "3px solid var(--accent)" }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent)", marginBottom: 4 }}>
          {lang === "pt" ? "127 V ou 220 V?" : "127 V or 220 V?"}
        </div>
        <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          {lang === "pt"
            ? "Confira a tomada e o rótulo. Um carregador de 100 a 240 V aceita as duas tensões. O adaptador simples mantém a tensão da tomada."
            : "Check the outlet and the input label. A charger marked 100 to 240 V covers both. A plug adapter alone won't change the voltage."}
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SVG plug illustrations
// ---------------------------------------------------------------------------

function PlugSVG({ pins, fits }: { pins: PlugType["pins"]; fits: boolean }): JSX.Element {
  const color = fits ? "#2db6a6" : "var(--muted)";
  const bg = fits ? "rgba(45, 182, 166, 0.06)" : "rgba(255, 255, 255, 0.03)";

  return (
    <svg
      viewBox="0 0 60 50"
      width={60}
      height={50}
      style={{ display: "block", margin: "0 auto" }}
      role="img"
      aria-hidden="true"
    >
      {/* Socket outline */}
      <rect x={5} y={5} width={50} height={40} rx={8} fill={bg} stroke={color} strokeWidth={1.5} />

      {/* Type C: THIN round pins (4mm), no ground */}
      {pins === "two-thin" && (
        <>
          <circle cx={22} cy={25} r={2} fill={color} />
          <circle cx={38} cy={25} r={2} fill={color} />
        </>
      )}

      {/* Type N: standard round pins + ground BELOW center (inverted triangle) */}
      {pins === "three-round-brazil" && (
        <>
          <circle cx={22} cy={20} r={2.8} fill={color} />
          <circle cx={38} cy={20} r={2.8} fill={color} />
          <circle cx={30} cy={33} r={2.5} fill={color} />
          {/* Socket holes shown as lighter rings */}
          <circle cx={22} cy={20} r={4} fill="none" stroke={color} strokeWidth={0.5} opacity={0.3} />
          <circle cx={38} cy={20} r={4} fill="none" stroke={color} strokeWidth={0.5} opacity={0.3} />
          <circle cx={30} cy={33} r={3.5} fill="none" stroke={color} strokeWidth={0.5} opacity={0.3} />
        </>
      )}

      {/* Type G: 3 RECTANGULAR pins (UK style) */}
      {pins === "three-rect" && (
        <>
          <rect x={24} y={13} width={12} height={4} rx={1} fill={color} />
          <rect x={20} y={26} width={4} height={10} rx={1} fill={color} />
          <rect x={36} y={26} width={4} height={10} rx={1} fill={color} />
        </>
      )}

      {/* Type J: round pins + ground ABOVE center (triangle, Swiss offset) */}
      {pins === "three-round-swiss" && (
        <>
          <circle cx={22} cy={30} r={2.8} fill={color} />
          <circle cx={38} cy={30} r={2.8} fill={color} />
          {/* Swiss ground pin centered above — note: in Type J, ground is centered unlike some references */}
          <circle cx={30} cy={17} r={2.5} fill={color} />
          <circle cx={22} cy={30} r={4} fill="none" stroke={color} strokeWidth={0.5} opacity={0.3} />
          <circle cx={38} cy={30} r={4} fill="none" stroke={color} strokeWidth={0.5} opacity={0.3} />
          <circle cx={30} cy={17} r={3.5} fill="none" stroke={color} strokeWidth={0.5} opacity={0.3} />
        </>
      )}
    </svg>
  );
}
