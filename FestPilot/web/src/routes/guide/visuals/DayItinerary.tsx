/**
 * Day itinerary for "day-one" and "day-two" articles.
 *
 * Numbered stops for one-day São Paulo itineraries.
 * Data from approved articles (PDF p52 day-one, p53 day-two).
 */

interface Stop {
  icon: string;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
}

interface DayData {
  titleEn: string;
  titlePt: string;
  color: string;
  stops: Stop[];
  tipEn: string;
  tipPt: string;
}

const DAYS: Record<string, DayData> = {
  "day-one": {
    titleEn: "Avenida Paulista walk",
    titlePt: "Passeio na Avenida Paulista",
    color: "var(--accent)",
    stops: [
      {
        icon: "museum",
        nameEn: "MASP",
        namePt: "MASP",
        descEn: "Start at the red museum building. Free Tuesdays (check).",
        descPt: "Comece no prédio vermelho. Terças grátis (confirme).",
      },
      {
        icon: "forest",
        nameEn: "Parque Trianon",
        namePt: "Parque Trianon",
        descEn: "Cross the avenue for a quick break under the trees.",
        descPt: "Atravesse a avenida para descansar entre as árvores.",
      },
      {
        icon: "panorama",
        nameEn: "Sesc Avenida Paulista",
        namePt: "Sesc Avenida Paulista",
        descEn: "Check the viewing deck schedule. Book ahead if needed.",
        descPt: "Veja o horário do mirante. Reserve se necessário.",
      },
    ],
    tipEn: "Check if Ruas Abertas is running on Sunday, 25 April.",
    tipPt: "Veja se a Ruas Abertas acontece no domingo, 25 de abril.",
  },
  "day-two": {
    titleEn: "Liberdade + Ipiranga",
    titlePt: "Liberdade + Ipiranga",
    color: "#e67e22",
    stops: [
      {
        icon: "ramen_dining",
        nameEn: "Liberdade",
        namePt: "Liberdade",
        descEn: "Start near Japão-Liberdade station. Japanese lunch.",
        descPt: "Comece perto da estação Japão-Liberdade. Almoço japonês.",
      },
      {
        icon: "account_balance",
        nameEn: "Museu do Ipiranga",
        namePt: "Museu do Ipiranga",
        descEn: "Check tickets and hours before you go.",
        descPt: "Veja ingressos e horários antes de ir.",
      },
      {
        icon: "coffee",
        nameEn: "Café or rooftop",
        namePt: "Café ou rooftop",
        descEn: "For a slower afternoon, pick a café then a rooftop.",
        descPt: "Para uma tarde tranquila, café e depois um rooftop.",
      },
    ],
    tipEn: "If you want the Liberdade street market, check weekend dates.",
    tipPt: "Se quiser a feira da Liberdade, confira os dias de fim de semana.",
  },
};

interface Props {
  article: "day-one" | "day-two";
  lang: "en" | "pt";
}

export function DayItinerary({ article, lang }: Props): JSX.Element {
  const day = DAYS[article];
  if (!day) return <></>;

  return (
    <div className="guide-visual day-itinerary" data-testid={`guide-visual-${article}`}>
      <div style={{ fontSize: 13, fontWeight: 700, color: day.color, marginBottom: 8, textTransform: "uppercase", letterSpacing: 1 }}>
        {lang === "pt" ? day.titlePt : day.titleEn}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
        {day.stops.map((stop, i) => (
          <div key={i} style={{ display: "flex", gap: 12, position: "relative" }}>
            {/* Vertical connector line */}
            {i < day.stops.length - 1 && (
              <div style={{
                position: "absolute", left: 15, top: 32, bottom: -8,
                width: 2, background: "var(--border)",
              }} />
            )}
            <div style={{
              width: 32, height: 32, borderRadius: "50%", background: day.color,
              color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 14, fontWeight: 800, flexShrink: 0, zIndex: 1,
            }}>
              {i + 1}
            </div>
            <div className="glass" style={{ flex: 1, borderRadius: 12, padding: "10px 14px", marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span className="ms" style={{ fontSize: 18, color: day.color }}>{stop.icon}</span>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? stop.namePt : stop.nameEn}
                </div>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 0 24px", lineHeight: 1.5 }}>
                {lang === "pt" ? stop.descPt : stop.descEn}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 4, borderLeft: `3px solid ${day.color}` }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: day.color, verticalAlign: "middle", marginRight: 4 }}>tips_and_updates</span>
          {lang === "pt" ? day.tipPt : day.tipEn}
        </p>
      </div>
    </div>
  );
}
