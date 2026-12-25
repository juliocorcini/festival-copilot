/**
 * Pearls payment step guide for the "pearls" article.
 *
 * 4-step bracelet activation and usage flow.
 * Data from approved pearls article (s006, s062, s063).
 * Visual reference: PDF page 45.
 */

interface PearlStep {
  numberLabel: string;
  titleEn: string;
  titlePt: string;
  descEn: string;
  descPt: string;
  icon: string;
  color: string;
}

const STEPS: PearlStep[] = [
  {
    numberLabel: "1",
    titleEn: "Activate your bracelet",
    titlePt: "Ative a pulseira",
    descEn: "Open your Tomorrowland Account. Follow activation steps and confirm the correct bracelet is linked.",
    descPt: "Abra sua conta Tomorrowland. Siga os passos de ativação e confirme que a pulseira certa está vinculada.",
    icon: "contactless",
    color: "#2db6a6",
  },
  {
    numberLabel: "2",
    titleEn: "Load credit (Pearls)",
    titlePt: "Coloque saldo (Pearls)",
    descEn: "Top up before your first purchase. Save your receipts for reference.",
    descPt: "Faça o carregamento antes da primeira compra. Guarde os comprovantes.",
    icon: "account_balance_wallet",
    color: "var(--accent)",
  },
  {
    numberLabel: "3",
    titleEn: "Pay with bracelet",
    titlePt: "Pague com a pulseira",
    descEn: "Use it for food and drinks at the festival. Compare your balance with receipts if something looks wrong.",
    descPt: "Use para comer e beber no festival. Compare saldo e comprovantes se algo parecer errado.",
    icon: "restaurant",
    color: "#3498db",
  },
  {
    numberLabel: "4",
    titleEn: "Keep bracelet for refund",
    titlePt: "Guarde para o reembolso",
    descEn: "After the last set, keep the bracelet. Check if your payment method needs a manual refund and the deadline.",
    descPt: "Depois do último show, guarde a pulseira. Veja se precisa pedir reembolso manual e o prazo.",
    icon: "savings",
    color: "#9B59B6",
  },
];

interface Props {
  lang: "en" | "pt";
}

export function PearlsSteps({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual pearls-steps" data-testid="guide-visual-pearls">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {STEPS.map((step) => (
          <div
            key={step.numberLabel}
            className="glass"
            style={{ borderRadius: 12, padding: "12px 14px", borderLeft: `3px solid ${step.color}` }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  background: step.color,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <span className="ms" style={{ fontSize: 18, color: "#fff" }}>{step.icon}</span>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  {lang === "pt" ? step.titlePt : step.titleEn}
                </div>
                <p style={{ fontSize: 12, color: "var(--ink)", margin: "2px 0 0", lineHeight: 1.5 }}>
                  {lang === "pt" ? step.descPt : step.descEn}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
