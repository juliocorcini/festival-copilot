/**
 * Meeting point strategy for the "meetup" article.
 *
 * A/B meeting plan — primary and backup spots with times.
 * Data from approved meetup article.
 * Visual reference: PDF page 49.
 */

interface MeetingPoint {
  labelEn: string;
  labelPt: string;
  timeEn: string;
  timePt: string;
  descEn: string;
  descPt: string;
  color: string;
  icon: string;
}

const POINTS: MeetingPoint[] = [
  {
    labelEn: "A — Primary spot",
    labelPt: "A — Ponto principal",
    timeEn: "e.g. 18:00",
    timePt: "ex. 18:00",
    descEn: "Meet beside a particular sign. Take a photo in daylight.",
    descPt: "Encontrem ao lado de uma placa específica. Tirem foto de dia.",
    color: "#2db6a6",
    icon: "location_on",
  },
  {
    labelEn: "B — Backup spot",
    labelPt: "B — Ponto reserva",
    timeEn: "e.g. 18:30",
    timePt: "ex. 18:30",
    descEn: "If anyone is missing, meet here 30 minutes later.",
    descPt: "Se alguém não aparecer, encontrem aqui 30 minutos depois.",
    color: "var(--accent)",
    icon: "pin_drop",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function MeetupPlan({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual meetup-plan" data-testid="guide-visual-meetup">
      {/* Strategy cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {POINTS.map((pt, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "14px 14px", borderLeft: `3px solid ${pt.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  background: pt.color,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <span className="ms" style={{ fontSize: 20, color: "#fff" }}>{pt.icon}</span>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? pt.labelPt : pt.labelEn}
                </div>
                <div style={{ fontSize: 12, color: pt.color, fontWeight: 600 }}>
                  {lang === "pt" ? pt.timePt : pt.timeEn}
                </div>
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, paddingLeft: 46, lineHeight: 1.5 }}>
              {lang === "pt" ? pt.descPt : pt.descEn}
            </p>
          </div>
        ))}
      </div>

      {/* Connecting line between A and B */}
      <div style={{ display: "flex", justifyContent: "center", padding: "4px 0" }}>
        <div style={{ width: 2, height: 0, background: "var(--border)" }} />
      </div>

      {/* Tip */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--muted)" }}
      >
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--muted)", verticalAlign: "middle", marginRight: 4 }}>tips_and_updates</span>
          {lang === "pt"
            ? "Escolham dois pontos de dia, marquem horários e tirem foto de cada um. Se perder o primeiro encontro, vá ao segundo."
            : "Pick two landmarks in daylight. Set a time for each and take a photo. If you miss the first meeting, go to the second."}
        </p>
      </div>
    </div>
  );
}
