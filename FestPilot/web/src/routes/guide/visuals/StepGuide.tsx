/**
 * Step-by-step guide visual for articles with sequential instructions.
 *
 * Used by: personalize (bracelet personalization), metro-app (transit app setup).
 * Shows numbered steps with icons and clear actions.
 */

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
    icon: "download",
    headingEn: "Download the app",
    headingPt: "Baixe o app",
    textEn: "Search for the official metro/CPTM app in your app store.",
    textPt: "Procure o app oficial do metrô/CPTM na loja de aplicativos.",
  },
  {
    icon: "explore",
    headingEn: "Plan your route",
    headingPt: "Planeje sua rota",
    textEn: "Enter your origin and destination to see lines, transfers and estimated time.",
    textPt: "Insira origem e destino para ver linhas, baldeações e tempo estimado.",
  },
  {
    icon: "schedule",
    headingEn: "Check schedules",
    headingPt: "Confira horários",
    textEn: "Metro runs approximately 4:40 to midnight. CPTM may differ on weekends.",
    textPt: "O metrô opera das 4h40 à meia-noite. A CPTM pode variar nos fins de semana.",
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
