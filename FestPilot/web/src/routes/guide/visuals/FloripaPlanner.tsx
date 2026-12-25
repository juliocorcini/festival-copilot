/**
 * Floripa week planner for the "floripa" article.
 *
 * Planning categories for a week in Florianópolis.
 * Data from approved floripa article (PDF p64).
 */

interface PlanStep {
  icon: string;
  color: string;
  titleEn: string;
  titlePt: string;
  descEn: string;
  descPt: string;
}

const PLAN: PlanStep[] = [
  {
    icon: "event",
    color: "var(--accent)",
    titleEn: "Pick a base",
    titlePt: "Escolha uma base",
    descEn: "Mark your favourite beaches and the party venue on a map. Stay near what you'll visit most.",
    descPt: "Marque suas praias favoritas e a casa noturna no mapa. Fique perto do que mais vai visitar.",
  },
  {
    icon: "music_note",
    color: "#e67e22",
    titleEn: "Check party dates first",
    titlePt: "Veja as datas das festas antes",
    descEn: "Electronic music scene — check We Go Out for event dates before picking where to stay.",
    descPt: "Cena de música eletrônica — veja We Go Out para datas dos eventos antes de reservar.",
  },
  {
    icon: "calendar_month",
    color: "#2db6a6",
    titleEn: "Leave a day open",
    titlePt: "Deixe um dia livre",
    descEn: "Keep a spare day to revisit a beach you loved or swap plans if the weather changes.",
    descPt: "Reserve um dia para revisitar uma praia que amou ou trocar planos se o tempo mudar.",
  },
  {
    icon: "flight",
    color: "#3498db",
    titleEn: "Airport rule",
    titlePt: "Regra do aeroporto",
    descEn: "Add up pack + camp exit + terminal + check-in. Fly later rather than rush.",
    descPt: "Some tempo de arrumar + sair + terminal + check-in. Voe mais tarde em vez de correr.",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function FloripaPlanner({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual floripa-planner" data-testid="guide-visual-floripa">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {PLAN.map((p, i) => (
          <div key={i} className="glass" style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${p.color}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: p.color }}>{p.icon}</span>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                {lang === "pt" ? p.titlePt : p.titleEn}
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 0 28px", lineHeight: 1.5 }}>
              {lang === "pt" ? p.descPt : p.descEn}
            </p>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5, fontStyle: "italic" }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>thermostat</span>
          {lang === "pt"
            ? "O mar em Floripa pode ser mais frio do que no Nordeste. Leve uma canga e protetor."
            : "The sea in Floripa can feel cooler than in the Northeast. Bring a towel and sunscreen."}
        </p>
      </div>
    </div>
  );
}
