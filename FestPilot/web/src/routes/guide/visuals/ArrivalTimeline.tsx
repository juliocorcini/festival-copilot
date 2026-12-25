/**
 * Arrival timeline for the "camp-arrival" article.
 *
 * 3-step arrival day plan: travel → setup → party.
 * Data from approved camp-arrival article (s003, s002).
 * Visual reference: PDF page 39.
 */

interface TimelineStep {
  timeEn: string;
  timePt: string;
  titleEn: string;
  titlePt: string;
  descEn: string;
  descPt: string;
  icon: string;
  color: string;
}

const STEPS: TimelineStep[] = [
  {
    timeEn: "Thu 29 Apr",
    timePt: "Qui 29 abr",
    titleEn: "Arrive in daylight",
    titlePt: "Chegue com luz do dia",
    descEn: "Meet your group before going in if you want to pitch together. Stay in the marked area.",
    descPt: "Encontre o grupo antes de entrar se quiser montar barracas juntos. Fique na área indicada.",
    icon: "flight_land",
    color: "#2db6a6",
  },
  {
    timeEn: "Before dark",
    timePt: "Antes de escurecer",
    titleEn: "Set up camp",
    titlePt: "Monte o acampamento",
    descEn: "Locate showers, drinking water, first aid and your route back. Store valuables securely.",
    descPt: "Localize chuveiros, água potável, primeiros socorros e o caminho de volta. Guarde itens de valor.",
    icon: "camping",
    color: "var(--accent)",
  },
  {
    timeEn: "Evening",
    timePt: "À noite",
    titleEn: "The Gathering",
    titlePt: "The Gathering",
    descEn: "DreamVille and Global Journey include this opening party. Meet your neighbours.",
    descPt: "DreamVille e Global Journey incluem essa festa de abertura. Conheça seus vizinhos.",
    icon: "celebration",
    color: "#e040fb",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function ArrivalTimeline({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual arrival-timeline" data-testid="guide-visual-camp-arrival">
      <div style={{ position: "relative", paddingLeft: 24 }}>
        {/* Vertical line */}
        <div
          style={{
            position: "absolute",
            left: 15,
            top: 20,
            bottom: 20,
            width: 2,
            background: "var(--border)",
          }}
        />

        {STEPS.map((step, i) => (
          <div key={i} style={{ position: "relative", marginBottom: i < STEPS.length - 1 ? 16 : 0 }}>
            {/* Circle node */}
            <div
              style={{
                position: "absolute",
                left: -24,
                top: 0,
                width: 32,
                height: 32,
                borderRadius: "50%",
                background: step.color,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1,
              }}
            >
              <span className="ms" style={{ fontSize: 18, color: "#fff" }}>{step.icon}</span>
            </div>

            {/* Content card */}
            <div
              className="glass"
              style={{
                marginLeft: 20,
                borderRadius: 12,
                padding: "12px 14px",
                borderLeft: `3px solid ${step.color}`,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: step.color, textTransform: "uppercase", letterSpacing: 0.5 }}>
                {lang === "pt" ? step.timePt : step.timeEn}
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)", marginTop: 2 }}>
                {lang === "pt" ? step.titlePt : step.titleEn}
              </div>
              <p style={{ fontSize: 12, color: "var(--ink)", margin: "4px 0 0", lineHeight: 1.5 }}>
                {lang === "pt" ? step.descPt : step.descEn}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
