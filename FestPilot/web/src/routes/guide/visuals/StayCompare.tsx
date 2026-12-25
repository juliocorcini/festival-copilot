/**
 * Accommodation comparison for the "stay" article.
 *
 * Hotel vs DreamVille vs Mística.
 * Data from approved stay article (s012, s003, s007).
 * Visual reference: PDF page 31.
 */

interface StayOption {
  icon: string;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
  color: string;
  badge?: { en: string; pt: string };
  features: { en: string; pt: string; kind: "pro" | "neutral" | "warn" }[];
}

const OPTIONS: StayOption[] = [
  {
    icon: "camping",
    nameEn: "DreamVille",
    namePt: "DreamVille",
    descEn: "Magnificent Greens camping",
    descPt: "Camping no Magnificent Greens",
    color: "#2db6a6",
    badge: { en: "My pick", pt: "Minha escolha" },
    features: [
      { en: "Meet your neighbours", pt: "Conheça os vizinhos de barraca", kind: "pro" },
      { en: "Skip the long ride back", pt: "Evite a volta demorada ao hotel", kind: "pro" },
      { en: "Bring tent or choose a package", pt: "Traga barraca ou escolha um pacote", kind: "neutral" },
    ],
  },
  {
    icon: "auto_awesome",
    nameEn: "Mística (glamping)",
    namePt: "Mística (glamping)",
    descEn: "AC, deck, beds, storage",
    descPt: "Ar, deck, camas, espaço",
    color: "var(--accent)",
    features: [
      { en: "Nomade: AC + deck", pt: "Nomade: ar + deck", kind: "pro" },
      { en: "Orion: beds, seating, storage", pt: "Orion: camas, assento, espaço", kind: "pro" },
      { en: "2P sold out Dec — check updates", pt: "2P esgotou em dez — acompanhe", kind: "warn" },
    ],
  },
  {
    icon: "hotel",
    nameEn: "Hotel in São Paulo",
    namePt: "Hotel em São Paulo",
    descEn: "Private shower, proper bed",
    descPt: "Chuveiro privado, cama de verdade",
    color: "var(--muted)",
    features: [
      { en: "Look near the return shuttle stop", pt: "Procure perto do ponto de volta", kind: "pro" },
      { en: "Getting back after last set can take hours", pt: "A volta depois do último show pode demorar horas", kind: "warn" },
    ],
  },
];

interface Props {
  lang: "en" | "pt";
}

export function StayCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual stay-compare" data-testid="guide-visual-stay">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {OPTIONS.map((opt, i) => (
          <div
            key={i}
            className="glass"
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              borderLeft: `3px solid ${opt.color}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
              <span className="ms" style={{ fontSize: 22, color: opt.color }}>{opt.icon}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? opt.namePt : opt.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? opt.descPt : opt.descEn}
                </div>
              </div>
              {opt.badge && (
                <span
                  style={{
                    marginLeft: "auto",
                    fontSize: 10,
                    fontWeight: 700,
                    color: opt.color,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    whiteSpace: "nowrap",
                    lineHeight: "22px",
                  }}
                >
                  {lang === "pt" ? opt.badge.pt : opt.badge.en}
                </span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 30 }}>
              {opt.features.map((f, j) => {
                const text = lang === "pt" ? f.pt : f.en;
                const iconName = f.kind === "pro" ? "check" : f.kind === "warn" ? "warning" : "remove";
                const iconColor = f.kind === "pro" ? "#2db6a6" : f.kind === "warn" ? "var(--accent)" : "var(--muted)";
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
