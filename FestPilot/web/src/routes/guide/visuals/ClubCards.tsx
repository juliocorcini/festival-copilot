/**
 * SP nightlife venue cards for the "clubs" article.
 *
 * Key clubs with distinguishing features.
 * Data from approved clubs article (PDF p58).
 */

interface Venue {
  name: string;
  icon: string;
  color: string;
  typeEn: string;
  typePt: string;
  descEn: string;
  descPt: string;
}

const VENUES: Venue[] = [
  {
    name: "D-Edge",
    icon: "equalizer",
    color: "var(--accent)",
    typeEn: "Electronic club",
    typePt: "Club eletrônico",
    descEn: "One of SP's top electronic clubs. Check the calendar.",
    descPt: "Um dos melhores clubs eletrônicos de SP. Veja a agenda.",
  },
  {
    name: "Ephigenia",
    icon: "nightlife",
    color: "#e67e22",
    typeEn: "Nightlife venue",
    typePt: "Casa noturna",
    descEn: "Check the night's programme before heading out.",
    descPt: "Veja a programação antes de ir.",
  },
  {
    name: "Iccarus",
    icon: "roofing",
    color: "#3498db",
    typeEn: "43rd floor rooftop",
    typePt: "Rooftop no 43° andar",
    descEn: "Dinner + club night with a view of São Paulo.",
    descPt: "Jantar + festa com vista de São Paulo.",
  },
  {
    name: "Crema Club",
    icon: "music_note",
    color: "#2db6a6",
    typeEn: "Pinheiros venue",
    typePt: "Casa em Pinheiros",
    descEn: "Add to the list if you're around Pinheiros.",
    descPt: "Inclua se estiver por Pinheiros.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function ClubCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual club-cards" data-testid="guide-visual-clubs">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {VENUES.map((v, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${v.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: v.color }}>{v.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>{v.name}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{lang === "pt" ? v.typePt : v.typeEn}</div>
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 0 28px", lineHeight: 1.5 }}>
              {lang === "pt" ? v.descPt : v.descEn}
            </p>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>directions_car</span>
          {lang === "pt"
            ? "Cheque o promoter, endereço e horário. Planeje a volta antes do último trem."
            : "Check the promoter, address and opening time. Plan the ride back before the last train."}
        </p>
      </div>
    </div>
  );
}
