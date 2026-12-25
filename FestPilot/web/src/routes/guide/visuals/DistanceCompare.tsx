/**
 * Distance comparison for the "vcp" article.
 *
 * Campinas vs São Paulo distance to Parque Maeda.
 * Data from approved vcp article (s036, s041, s042, s007).
 * Visual reference: PDF page 27.
 */

interface DistanceEntry {
  fromEn: string;
  fromPt: string;
  km: number;
  color: string;
}

const DISTANCES: DistanceEntry[] = [
  { fromEn: "Campinas → Maeda", fromPt: "Campinas → Maeda", km: 67, color: "#2db6a6" },
  { fromEn: "São Paulo → Maeda", fromPt: "São Paulo → Maeda", km: 92, color: "var(--accent)" },
];

const MAX_KM = 92;

interface Props {
  lang: "en" | "pt";
}

export function DistanceCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual distance-compare" data-testid="guide-visual-vcp">
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {DISTANCES.map((d, i) => {
          const pct = (d.km / MAX_KM) * 100;
          return (
            <div key={i}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
                  {lang === "pt" ? d.fromPt : d.fromEn}
                </span>
                <span style={{ fontSize: 13, fontWeight: 800, color: d.color }}>
                  {d.km} km
                </span>
              </div>
              <div
                style={{
                  width: "100%",
                  height: 8,
                  borderRadius: 4,
                  background: "var(--border)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    borderRadius: 4,
                    background: d.color,
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Note */}
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 10, lineHeight: 1.4, textAlign: "center" }}>
        {lang === "pt"
          ? "Distâncias entre cidades, não entre terminais. Referência de um guia local."
          : "City distances, not terminal-to-terminal. Reference from a local guide."}
      </p>
    </div>
  );
}
