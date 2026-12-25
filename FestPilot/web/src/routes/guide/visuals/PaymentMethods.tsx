/**
 * Payment methods visual for the "cards" article.
 *
 * Shows crédito vs débito distinction, Pix explanation,
 * and practical tips for foreign visitors.
 *
 * Data: from approved cards.json with sources s020-s022.
 * Visual reference: PDF page 17.
 */

// ---------------------------------------------------------------------------
// Data from approved cards.json
// ---------------------------------------------------------------------------

interface PaymentOption {
  icon: string;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
  tipEn: string;
  tipPt: string;
  color: string;
}

const OPTIONS: PaymentOption[] = [
  {
    icon: "credit_card",
    nameEn: "Crédito",
    namePt: "Crédito",
    descEn: "Foreign debit cards often need to be run as crédito in Brazil",
    descPt: "Cartões de débito estrangeiros costumam funcionar como crédito no Brasil",
    tipEn: "\"Pode passar no crédito, por favor?\"",
    tipPt: "\"Pode passar no crédito, por favor?\"",
    color: "var(--accent)",
  },
  {
    icon: "qr_code_2",
    nameEn: "Pix",
    namePt: "Pix",
    descEn: "Brazil's instant payment. Some vendors take only Pix, no card reader",
    descPt: "Pagamento instantâneo. Alguns ambulantes aceitam só Pix, sem maquininha",
    tipEn: "\"Aceita cartão?\" — ask before ordering",
    tipPt: "\"Aceita cartão?\" — pergunte antes de pedir",
    color: "#2db6a6",
  },
  {
    icon: "local_atm",
    nameEn: "Cash (R$)",
    namePt: "Dinheiro (R$)",
    descEn: "Useful as backup. Some street vendors are cash-only",
    descPt: "Útil como reserva. Alguns vendedores de rua aceitam só dinheiro",
    tipEn: "Carry a little in small notes",
    tipPt: "Leve notas trocadas",
    color: "var(--muted)",
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  lang: "en" | "pt";
}

export function PaymentMethods({ lang }: Props): JSX.Element {
  return (
    <div className="guide-visual payment-methods" data-testid="guide-visual-cards">
      {/* Payment options */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {OPTIONS.map((opt, i) => (
          <div
            key={i}
            className="glass"
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 12,
              padding: "14px 14px",
              borderRadius: 12,
              borderLeft: `3px solid ${opt.color}`,
            }}
          >
            <span
              className="ms"
              style={{ fontSize: 24, color: opt.color, flexShrink: 0, marginTop: 0 }}
            >
              {opt.icon}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", marginBottom: 2 }}>
                {lang === "pt" ? opt.namePt : opt.nameEn}
              </div>
              <p style={{ fontSize: 13, color: "var(--ink)", margin: "0 0 6px", lineHeight: 1.4 }}>
                {lang === "pt" ? opt.descPt : opt.descEn}
              </p>
              {/* Tip as a quoted phrase */}
              <div
                style={{
                  fontSize: 12,
                  color: opt.color,
                  fontWeight: 600,
                  fontStyle: opt.tipEn.startsWith('"') ? "italic" : "normal",
                }}
              >
                {lang === "pt" ? opt.tipPt : opt.tipEn}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Common networks in Brazil */}
      <div
        className="glass"
        style={{ padding: "10px 14px", borderRadius: 10, marginTop: 12 }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 }}>
          {lang === "pt" ? "Redes comuns no Brasil" : "Common networks in Brazil"}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {["Visa", "Mastercard", "Elo", "Pix"].map((m) => (
            <span
              key={m}
              style={{
                fontSize: 11,
                padding: "4px 10px",
                borderRadius: 20,
                background: "var(--glass)",
                color: "var(--ink)",
                fontWeight: 500,
              }}
            >
              {m}
            </span>
          ))}
        </div>
        <p style={{ fontSize: 11, color: "var(--muted)", margin: "6px 0 0", lineHeight: 1.4 }}>
          {lang === "pt"
            ? "Verifique os métodos aceitos em cada loja ou vendedor antes de comprar."
            : "Check accepted methods at each store or vendor before you buy."}
        </p>
      </div>
    </div>
  );
}
