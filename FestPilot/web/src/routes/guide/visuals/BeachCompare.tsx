/**
 * Beach comparison cards for the "beach" article.
 *
 * Compare SP-reachable beaches with drive time + character.
 * Data from approved beach article (PDF p62).
 */

interface Beach {
  nameEn: string;
  namePt: string;
  icon: string;
  color: string;
  driveEn: string;
  drivePt: string;
  forEn: string;
  forPt: string;
  tipEn: string;
  tipPt: string;
}

const BEACHES: Beach[] = [
  {
    nameEn: "Santos",
    namePt: "Santos",
    icon: "lunch_dining",
    color: "#2db6a6",
    driveEn: "~1 h from SP",
    drivePt: "~1 h de SP",
    forEn: "Lunch and a walk by the sea",
    forPt: "Almoço e caminhada à beira-mar",
    tipEn: "Closest day trip from São Paulo",
    tipPt: "Bate-volta mais próximo de São Paulo",
  },
  {
    nameEn: "Guarujá",
    namePt: "Guarujá",
    icon: "surfing",
    color: "var(--accent)",
    driveEn: "~1.5 h from SP",
    drivePt: "~1,5 h de SP",
    forEn: "Beach day — check water conditions",
    forPt: "Dia de praia — confira as condições",
    tipEn: "Check traffic on the way back",
    tipPt: "Confira o trânsito na volta",
  },
  {
    nameEn: "Ilhabela",
    namePt: "Ilhabela",
    icon: "sailing",
    color: "#e67e22",
    driveEn: "~3 h + ferry",
    drivePt: "~3 h + balsa",
    forEn: "Julio's favourite — stay overnight",
    forPt: "Favorita do Julio — pernoite",
    tipEn: "Check ferry wait before leaving",
    tipPt: "Cheque a fila da balsa antes de sair",
  },
  {
    nameEn: "Ubatuba",
    namePt: "Ubatuba",
    icon: "water",
    color: "#3498db",
    driveEn: "~3 h from SP",
    drivePt: "~3 h de SP",
    forEn: "Beautiful beaches, no ferry needed",
    forPt: "Praias lindas, sem balsa",
    tipEn: "Best with 2+ days on the coast",
    tipPt: "Melhor com 2+ dias no litoral",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function BeachCompare({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual beach-compare" data-testid="guide-visual-beach">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {BEACHES.map((b, i) => (
          <div
            key={i}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${b.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span className="ms" style={{ fontSize: 20, color: b.color }}>{b.icon}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? b.namePt : b.nameEn}
                </div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                  {lang === "pt" ? b.drivePt : b.driveEn}
                </div>
              </div>
            </div>
            <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 4px 28px", lineHeight: 1.5 }}>
              {lang === "pt" ? b.forPt : b.forEn}
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: 28 }}>
              <span className="ms" style={{ fontSize: 14, color: b.color }}>tips_and_updates</span>
              <span style={{ fontSize: 12, color: "var(--muted)", fontStyle: "italic" }}>
                {lang === "pt" ? b.tipPt : b.tipEn}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="glass" style={{ padding: "10px 14px", borderRadius: 10, marginTop: 8, borderLeft: "3px solid var(--accent)" }}>
        <p style={{ fontSize: 12, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
          <span className="ms" style={{ fontSize: 14, color: "var(--accent)", verticalAlign: "middle", marginRight: 4 }}>schedule</span>
          {lang === "pt"
            ? "Deixe folga antes de um voo internacional. Dê uma noite ao litoral se puder."
            : "Leave a buffer before an international flight. Give the coast a night of its own."}
        </p>
      </div>
    </div>
  );
}
