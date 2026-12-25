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
      { en: "You must bring your own tent", pt: "Você precisa levar sua barraca", included: false },
      { en: "Pick a spot in assigned area", pt: "Escolha o espaço na área indicada", included: true },
      { en: "⚠ Budget for sleeping gear + baggage", pt: "⚠ Inclua itens de dormir e bagagem no custo", included: true },
    ],
  },
  {
    nameEn: "VidaNova 2P",
    namePt: "VidaNova 2P",
    icon: "camping",
    color: "var(--accent)",
    tentIncluded: true,
    features: [
      { en: "Tent for two in Magnificent Greens", pt: "Barraca para dois no Magnificent Greens", included: true },
      { en: "Double air mattress", pt: "Colchão inflável de casal", included: true },
      { en: "⚠ Check what bedding to bring", pt: "⚠ Confira o que levar de roupa de cama", included: true },
    ],
  },
  {
    nameEn: "Easy Tent 2P",
    namePt: "Easy Tent 2P",
    icon: "house",
    color: "#2db6a6",
    tentIncluded: true,
    features: [
      { en: "Double air mattress + two sleeping bags", pt: "Colchão de casal + dois sacos de dormir", included: true },
      { en: "Light, mirror and lock", pt: "Luz, espelho e cadeado", included: true },
      { en: "⚠ Leave room if you plan to take the tent home", pt: "⚠ Reserve espaço na mala se quiser levar a barraca", included: true },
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
                <div style={{ fontSize: 11, color: tent.tentIncluded ? "#2db6a6" : "#e74c3c" }}>
                  {tent.tentIncluded
                    ? (lang === "pt" ? "✓ Barraca inclusa" : "✓ Tent included")
                    : (lang === "pt" ? "⚠ Leve a sua barraca" : "⚠ Bring your own tent")}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 28 }}>
              {tent.features.map((f, j) => {
                const rawText = lang === "pt" ? f.pt : f.en;
                const isWarning = rawText.startsWith("⚠");
                const text = rawText.replace(/^⚠\s*/, "");
                return (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <span className="ms" style={{ fontSize: 13, color: isWarning ? "var(--accent)" : f.included ? "#2db6a6" : "var(--muted)" }}>
                      {isWarning ? "warning" : f.included ? "check" : "close"}
                    </span>
                    <span style={{ fontSize: 12, color: isWarning ? "var(--ink)" : f.included ? "var(--ink)" : "var(--muted)" }}>
                      {text}
                    </span>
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
