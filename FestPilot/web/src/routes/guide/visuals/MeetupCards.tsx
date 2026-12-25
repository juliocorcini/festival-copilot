/**
 * Pre-party meetup venue cards for the "preparty" article.
 *
 * Shows meetup venue options with practical tips.
 * Data from approved preparty article (PDF p60).
 */

interface Spot {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  descEn: string;
  descPt: string;
}

const SPOTS: Spot[] = [
  {
    nameEn: "Pinheiros",
    namePt: "Pinheiros",
    icon: "local_bar",
    color: "var(--accent)",
    descEn: "Previous group meetups. Good for talking.",
    descPt: "Encontros anteriores do grupo. Bom para conversar.",
  },
  {
    nameEn: "High Line",
    namePt: "High Line",
    icon: "roofing",
    color: "#e67e22",
    descEn: "Julio also likes this as an option.",
    descPt: "Julio também gosta como opção.",
  },
  {
    nameEn: "Balsa Bar",
    namePt: "Balsa Bar",
    icon: "water",
    color: "#3498db",
    descEn: "Another option from Julio's list.",
    descPt: "Outra opção da lista do Julio.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function MeetupCards({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual meetup-cards" data-testid="guide-visual-preparty">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {SPOTS.map((s, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${s.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="ms" style={{ fontSize: 20, color: s.color }}>{s.icon}</span>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? s.namePt : s.nameEn}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  {lang === "pt" ? s.descPt : s.descEn}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>tips_and_updates</span>
          {lang === "pt"
            ? "Pergunte sobre couvert, consumação mínima e contas separadas antes de levar a galera."
            : "Ask about cover charge, minimum spend and separate tabs before bringing the whole group."}
        </p>
      </div>
    </div>
  );
}
