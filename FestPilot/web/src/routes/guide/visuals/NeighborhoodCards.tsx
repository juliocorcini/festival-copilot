/**
 * São Paulo neighborhood cards for the "sao-paulo" article.
 *
 * Compare key SP neighborhoods for festival visitors.
 * Data from approved sao-paulo article + candidate JSON (s046, s053).
 * Visual reference: PDF page 34.
 */

interface Neighborhood {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  forEn: string;
  forPt: string;
  tipEn: string;
  tipPt: string;
}

const NEIGHBORHOODS: Neighborhood[] = [
  {
    nameEn: "Paulista",
    namePt: "Paulista",
    icon: "museum",
    color: "var(--accent)",
    forEn: "Museums, walks, cafés",
    forPt: "Museus, caminhadas, cafés",
    tipEn: "MASP, Japan Town, Sunday street fair",
    tipPt: "MASP, Liberdade, feira de domingo",
  },
  {
    nameEn: "Pinheiros",
    namePt: "Pinheiros",
    icon: "restaurant",
    color: "#2db6a6",
    forEn: "Dinner, craft bars, vinyl shops",
    forPt: "Jantar, bares artesanais, discos",
    tipEn: "Walk to Vila Madalena for street art",
    tipPt: "Caminhe até Vila Madalena para arte de rua",
  },
  {
    nameEn: "Itaim Bibi",
    namePt: "Itaim Bibi",
    icon: "nightlife",
    color: "var(--muted)",
    forEn: "Nightlife, rooftops, upscale dining",
    forPt: "Vida noturna, rooftops, alta gastronomia",
    tipEn: "Compare prices — this area is more expensive",
    tipPt: "Compare preços — a região é mais cara",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function NeighborhoodCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual neighborhood-cards" data-testid="guide-visual-sao-paulo">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {NEIGHBORHOODS.map((n, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${n.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: n.color }}>{n.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? n.namePt : n.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? n.forPt : n.forEn}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              <span className="ms" style={{ fontSize: 14, color: n.color }}>tips_and_updates</span>
              <span style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
                {lang === "pt" ? n.tipPt : n.tipEn}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
