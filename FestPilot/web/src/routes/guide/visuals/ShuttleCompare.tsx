/**
 * Shuttle type comparison for the "shuttle" article.
 *
 * Festival / DreamVille / N°1 shuttle comparison.
 * Data from approved shuttle article (s007, s048, s049, s011, s015).
 * Visual reference: PDF page 33.
 */

interface ShuttleOption {
  icon: string;
  nameEn: string;
  namePt: string;
  whenEn: string;
  whenPt: string;
  color: string;
  features: { en: string; pt: string; kind: "pro" | "neutral" | "warn" }[];
}

const SHUTTLES: ShuttleOption[] = [
  {
    icon: "directions_bus",
    nameEn: "Festival",
    namePt: "Festival",
    whenEn: "Friday to Sunday",
    whenPt: "Sexta a domingo",
    color: "#2db6a6",
    features: [
      { en: "Holiday Inn Anhembi, Hilton Morumbi, Barueri, SBC, Campinas, Rio", pt: "Holiday Inn Anhembi, Hilton Morumbi, Barueri, SBC, Campinas, Rio", kind: "pro" },
      { en: "Maeda stop ~300 m from main entrance", pt: "Parada no Maeda ~300 m da entrada principal", kind: "neutral" },
      { en: "Day Pass or Full Madness", pt: "Day Pass ou Full Madness", kind: "neutral" },
    ],
  },
  {
    icon: "camping",
    nameEn: "DreamVille",
    namePt: "DreamVille",
    whenEn: "Thursday, 29 April",
    whenPt: "Quinta, 29 de abril",
    color: "var(--accent)",
    features: [
      { en: "GRU Airport, Holiday Inn Anhembi, Campinas", pt: "Aeroporto GRU, Holiday Inn Anhembi, Campinas", kind: "pro" },
      { en: "Return on Monday, 3 May", pt: "Volta na segunda, 3 de maio", kind: "neutral" },
      { en: "Check bag allowance", pt: "⚠ Confira o limite de bagagem", kind: "warn" },
    ],
  },
  {
    icon: "star",
    nameEn: "N°1 and packages",
    namePt: "N°1 e pacotes",
    whenEn: "Per package",
    whenPt: "Por pacote",
    color: "var(--muted)",
    features: [
      { en: "Dedicated transport from SP and Itu", pt: "Transporte dedicado de SP e Itu", kind: "pro" },
      { en: "Check transfers included in your package", pt: "⚠ Confira os traslados incluídos no seu pacote", kind: "warn" },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function ShuttleCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual shuttle-compare" data-testid="guide-visual-shuttle">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {SHUTTLES.map((opt, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${opt.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="ms" style={{ fontSize: 22, color: opt.color }}>{opt.icon}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? opt.namePt : opt.nameEn}
                </div>
                <div style={{ fontSize: 11, color: opt.color, fontWeight: 600 }}>
                  {lang === "pt" ? opt.whenPt : opt.whenEn}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 30 }}>
              {opt.features.map((f, j) => {
                const rawText = lang === "pt" ? f.pt : f.en;
                const isWarn = rawText.startsWith("⚠") || f.kind === "warn";
                const text = rawText.replace(/^⚠\s*/, "");
                const iconName = isWarn ? "warning" : f.kind === "pro" ? "check" : "remove";
                const iconColor = isWarn ? "var(--accent)" : f.kind === "pro" ? "#2db6a6" : "var(--muted)";
                return (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <span className="ms" style={{ fontSize: 13, color: iconColor }}>{iconName}</span>
                    <span style={{ fontSize: 12, color: "var(--ink)" }}>{text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
