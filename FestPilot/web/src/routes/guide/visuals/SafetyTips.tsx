/**
 * Safety tips visual for the "luz-safety" article.
 *
 * Shows practical safety tips as cards with priority indicators.
 * Data from approved luz-safety article content.
 */

interface Tip {
  icon: string;
  headingEn: string;
  headingPt: string;
  textEn: string;
  textPt: string;
  level: "high" | "medium";
}

const TIPS: Tip[] = [
  {
    icon: "transfer_within_a_station",
    headingEn: "Inside Luz Station",
    headingPt: "Dentro da Estação da Luz",
    textEn: "Transfers between rail and metro are inside the station. Follow the signs without going outside. Use your phone to check the route when needed; stay normally aware of your belongings, as in any busy station. Ask staff for help.",
    textPt: "As baldeações entre trem e metrô acontecem dentro da estação. Siga as placas sem sair à rua. Use o celular para consultar o trajeto quando precisar; mantenha a atenção normal aos pertences, como em qualquer estação movimentada. Peça ajuda aos funcionários.",
    level: "medium",
  },
  {
    icon: "directions_walk",
    headingEn: "Outside: Luz, Sé and Santa Ifigênia",
    headingPt: "Na rua: Luz, Sé e Santa Ifigênia",
    textEn: "If visiting the surrounding area, prefer daylight, leave luggage at your accommodation and check your route before walking. Avoid using your phone distractedly on the street. This advice is for the area outside, not the station itself.",
    textPt: "Se for conhecer a região, prefira o dia, deixe as malas na hospedagem e confira o caminho antes de caminhar. Evite usar o celular distraidamente na rua. A orientação é para o entorno, não para dentro da estação.",
    level: "medium",
  },
  {
    icon: "directions_subway",
    headingEn: "Prefer metro when practical",
    headingPt: "Prefira o metrô quando for conveniente",
    textEn: "When stations are near both ends and service is operating, metro avoids road traffic and often costs less. For a remote destination, use the metro to the nearest practical station and take a ride from there.",
    textPt: "Quando origem e destino ficam perto de estações e o serviço funciona, o metrô evita trânsito e costuma custar menos. Para um destino distante, vá até a estação mais conveniente e pegue uma corrida a partir dali.",
    level: "medium",
  },
  {
    icon: "local_taxi",
    headingEn: "Uber/99 when needed",
    headingPt: "Uber/99 quando precisar",
    textEn: "After the last train, for long walks or with lots of luggage, compare Uber/99. Choose a well-lit pickup point and match the number plate, car and driver with the app before entering.",
    textPt: "Após o último trem, para caminhadas longas ou com muitas malas, compare Uber/99. Escolha um ponto iluminado e confira placa, carro e motorista no app antes de embarcar.",
    level: "medium",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function SafetyTips({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual safety-tips" data-testid="guide-visual-luz-safety">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {TIPS.map((tip, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 12,
              minWidth: 0,
              padding: "12px 14px",
              borderRadius: 10,
              borderLeft: `3px solid ${tip.level === "high" ? "#e74c3c" : "var(--accent)"}`,
            }}
          >
            <span
              className="ms"
              aria-hidden="true"
              style={{
                fontSize: 20,
                color: tip.level === "high" ? "#e74c3c" : "var(--accent)",
                flexShrink: 0,
                width: 20,
                overflow: "hidden",
                marginTop: 1,
              }}
            >
              {tip.icon}
            </span>
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 2 }}>
                {lang === "pt" ? tip.headingPt : tip.headingEn}
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
                {lang === "pt" ? tip.textPt : tip.textEn}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
