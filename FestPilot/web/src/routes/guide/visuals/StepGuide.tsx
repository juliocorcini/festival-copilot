/**
 * Step-by-step guide visual for articles with sequential instructions.
 *
 * Used by: personalize (bracelet personalization), metro-app (transit app setup).
 * Shows numbered steps with icons and clear actions.
 */

import { OfficialMetroTools } from "./OfficialMetroTools";

// ---------------------------------------------------------------------------
// Data definitions per article
// ---------------------------------------------------------------------------

interface Step {
  icon: string;
  headingEn: string;
  headingPt: string;
  textEn: string;
  textPt: string;
}

const PERSONALIZE_STEPS: Step[] = [
  {
    icon: "mail",
    headingEn: "Open the order",
    headingPt: "Abra o pedido",
    textEn: "Follow the link in the purchase confirmation. Sign in with the buying account.",
    textPt: "Siga o link da confirmação. Entre com a conta usada na compra.",
  },
  {
    icon: "badge",
    headingEn: "Match every name to an ID",
    headingPt: "Confira o nome de cada pessoa",
    textEn: "Copy each name exactly as it appears on the passport or ID.",
    textPt: "Copie cada nome como aparece no passaporte ou documento.",
  },
  {
    icon: "local_shipping",
    headingEn: "Delivery or pickup?",
    headingPt: "Entrega ou retirada?",
    textEn: "Check the delivery option in your area or pick up at the designated point.",
    textPt: "Veja a opção de entrega ou retire no ponto designado.",
  },
];

const METRO_APP_STEPS: Step[] = [
  {
    icon: "explore",
    headingEn: "Plan your journey",
    headingPt: "Planeje seu trajeto",
    textEn: "When both ends are near stations and lines are operating, metro or train is often the easiest choice: it avoids road traffic and generally saves money.",
    textPt: "Quando origem e destino ficam perto de estações e as linhas funcionam, metrô ou trem costuma ser a melhor opção: evita trânsito e geralmente economiza.",
  },
  {
    icon: "schedule",
    headingEn: "Check the current service",
    headingPt: "Confira o serviço no dia",
    textEn: "Check the hours and status of each line and operator; schedules can differ on weekends and holidays. Line 17 has its own schedule. For Airport Express, use Trivia's site.",
    textPt: "Confira os horários e a situação de cada linha e operadora; fins de semana e feriados podem variar. A Linha 17 tem horário próprio. Para o Expresso Aeroporto, consulte a Trivia.",
  },
  {
    icon: "local_taxi",
    headingEn: "Mix metro and ride apps",
    headingPt: "Combine metrô e aplicativos de corrida",
    textEn: "If a destination is far from a station, take the metro to the closest practical stop and compare Uber/99 for the remaining distance. After the last train, choose a ride from a well-lit pickup point.",
    textPt: "Se o destino fica longe de uma estação, vá de metrô até a estação mais conveniente e compare Uber/99 para o restante. Após o último trem, escolha um ponto iluminado para embarcar.",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  article: "personalize" | "metro-app";
  lang: "en" | "pt";
}

export function StepGuide({ article, lang }: Props): JSX.Element {
  const steps = article === "personalize" ? PERSONALIZE_STEPS : METRO_APP_STEPS;

  return (
    <div className="guide-visual step-guide" data-testid={`guide-visual-${article}`}>
      {article === "metro-app" && <OfficialMetroTools lang={lang} />}
      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
        {steps.map((step, i) => (
          <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            {/* Number + vertical line */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  background: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--bg)",
                  fontSize: 14,
                  fontWeight: 800,
                  fontFamily: "'Oswald', sans-serif",
                }}
              >
                {i + 1}
              </div>
              {i < steps.length - 1 && (
                <div style={{ width: 2, height: 24, background: "var(--border)", borderRadius: 1 }} />
              )}
            </div>

            {/* Content */}
            <div style={{ paddingBottom: i < steps.length - 1 ? 12 : 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span className="ms" style={{ fontSize: 16, color: "var(--accent)" }}>{step.icon}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                  {lang === "pt" ? step.headingPt : step.headingEn}
                </span>
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: 0, lineHeight: 1.5 }}>
                {lang === "pt" ? step.textPt : step.textEn}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
