/**
 * Tent package comparison for the "tent-package" article.
 *
 * Visual comparison of camping packages: Magnificent Greens 1P, VidaNova 2P, Easy Tent 2P.
 * Data from approved tent-package article + candidate JSON (s054-s056, s029, s012).
 * Visual reference: PDF page 37.
 */

interface TentOption {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  tentIncluded: boolean;
  features: { en: string; pt: string; included: boolean }[];
}

const TENTS: TentOption[] = [
  {
    nameEn: "Magnificent Greens 1P",
    namePt: "Magnificent Greens 1P",
    icon: "landscape",
    color: "var(--muted)",
    tentIncluded: false,
    features: [
      { en: "Bring your own tent", pt: "Leve sua barraca", included: true },
      { en: "Pick a spot in assigned area", pt: "Escolha o espaço na área indicada", included: true },
      { en: "Budget for sleeping gear", pt: "Inclua itens de dormir no custo", included: true },
      { en: "Tent included", pt: "Barraca inclusa", included: false },
    ],
  },
  {
    nameEn: "VidaNova 2P",
    namePt: "VidaNova 2P",
    icon: "camping",
    color: "var(--accent)",
    tentIncluded: true,
    features: [
      { en: "Tent for two included", pt: "Barraca para dois inclusa", included: true },
      { en: "Double air mattress", pt: "Colchão inflável de casal", included: true },
      { en: "Check bedding to bring", pt: "Confira roupa de cama", included: true },
      { en: "In Magnificent Greens", pt: "No Magnificent Greens", included: true },
    ],
  },
  {
    nameEn: "Easy Tent 2P",
    namePt: "Easy Tent 2P",
    icon: "house",
    color: "#2db6a6",
    tentIncluded: true,
    features: [
      { en: "Pre-pitched tent", pt: "Barraca pré-montada", included: true },
      { en: "Camp beds + sleeping bags", pt: "Camas de camping + sacos de dormir", included: true },
      { en: "LED light inside", pt: "Luz LED interna", included: true },
      { en: "Spectacular: 220V outlet", pt: "Spectacular: tomada 220V", included: true },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function TentCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual tent-compare" data-testid="guide-visual-tent-package">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {TENTS.map((tent, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${tent.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span className="ms" style={{ fontSize: 20, color: tent.color }}>{tent.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? tent.namePt : tent.nameEn}
                </div>
                <div style={{ fontSize: 11, color: tent.tentIncluded ? "#2db6a6" : "var(--muted)" }}>
                  {tent.tentIncluded
                    ? (lang === "pt" ? "✓ Barraca inclusa" : "✓ Tent included")
                    : (lang === "pt" ? "✗ Traga a sua" : "✗ Bring your own")}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 28 }}>
              {tent.features.map((f, j) => (
                <div key={j} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <span className="ms" style={{ fontSize: 13, color: f.included ? "#2db6a6" : "var(--muted)" }}>
                    {f.included ? "check" : "close"}
                  </span>
                  <span style={{ fontSize: 12, color: f.included ? "var(--ink)" : "var(--muted)" }}>
                    {lang === "pt" ? f.pt : f.en}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
